import { ApiError } from './apiError.js'
import { readServerSentEvents } from './sse.js'
import type {
  CreateMessageRequest,
  LocalImageBlockParam,
  MessageParam,
  MessageStreamEvent,
  MessageUsage,
  StopReason,
} from './types.js'

type OpenAIContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

type OpenAIMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string | OpenAIContentPart[]
}

type OpenAIRequest = {
  model: string
  messages: OpenAIMessage[]
  stream: true
}

type OpenAIUsage = {
  prompt_tokens?: number
  completion_tokens?: number
}

type OpenAIChunk = {
  error?: { message?: string } | string
  choices?: Array<{
    delta?: {
      content?: string | null
      reasoning_content?: string | null
      reasoning?: string | null
    }
    finish_reason?: string | null
  }>
  usage?: OpenAIUsage | null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

/** 把本地图片引用解析为 data URL；返回 null 表示原件缺失，跳过该图片。 */
export type OpenAIResolveImage = (source: LocalImageBlockParam['source']) => Promise<string | null>

const userContent = (
  content: Extract<MessageParam, { role: 'user' }>['content'],
  imageUrls: ReadonlyMap<string, string>
): string | OpenAIContentPart[] | null => {
  if (typeof content === 'string') {
    return content || null
  }
  const parts: OpenAIContentPart[] = []
  for (const block of content) {
    if (block.type === 'text') {
      if (block.text) {
        parts.push({ type: 'text', text: block.text })
      }
    } else if (block.type === 'image' && block.source.type === 'local') {
      const url = imageUrls.get(block.source.id)
      if (url) {
        parts.push({ type: 'image_url', image_url: { url } })
      }
    }
  }
  if (parts.length === 0) {
    return null
  }
  if (parts.every((part) => part.type === 'text')) {
    return parts.map((part) => (part.type === 'text' ? part.text : '')).join('') || null
  }
  return parts
}

/**
 * 转换文本与图片对话。OpenAI 的图片放在 user 消息的 image_url 内容块里，浏览器把本地原件
 * 压缩后转成 data URL 随请求发送。同一张图片只解析一次；消息中的图片并行处理，避免多图或历史图片
 * 逐张串行编码拖慢请求。DeepSeek 专属的 latest_reminder、服务端工具、安全审核和
 * 标题扩展不下发给 OpenAI 兼容服务；历史思考也不回传。
 */
export const toOpenAIRequest = async (
  body: CreateMessageRequest,
  resolveImage?: OpenAIResolveImage
): Promise<OpenAIRequest> => {
  const imageUrls = new Map<string, string>()
  if (resolveImage) {
    const sources = new Map<string, LocalImageBlockParam['source']>()
    for (const message of body.messages) {
      if (message.role !== 'user' || typeof message.content === 'string') {
        continue
      }
      for (const block of message.content) {
        if (
          block.type === 'image' &&
          block.source.type === 'local' &&
          !sources.has(block.source.id)
        ) {
          sources.set(block.source.id, block.source)
        }
      }
    }
    const resolved = await Promise.all(
      [...sources].map(async ([id, source]) => [id, await resolveImage(source)] as const)
    )
    for (const [id, url] of resolved) {
      if (url) {
        imageUrls.set(id, url)
      }
    }
  }
  const messages: OpenAIMessage[] = []
  if (body.system.trim()) {
    messages.push({ role: 'system', content: body.system })
  }
  for (const message of body.messages) {
    if (message.role === 'latest_reminder') {
      continue
    }
    if (message.role === 'user') {
      const content = userContent(message.content, imageUrls)
      if (content) {
        messages.push({ role: 'user', content })
      }
      continue
    }
    const content = message.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('')
    if (content) {
      messages.push({ role: 'assistant', content })
    }
  }
  return { model: body.model, messages, stream: true }
}

const mapStopReason = (reason: string | null | undefined): StopReason => {
  switch (reason) {
    case 'length':
      return 'max_tokens'
    case 'tool_calls':
    case 'function_call':
      return 'tool_use'
    case 'content_filter':
      return 'refusal'
    default:
      return 'end_turn'
  }
}

const toUsage = (usage: OpenAIUsage | null | undefined): MessageUsage => ({
  input_tokens: usage?.prompt_tokens ?? 0,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
  output_tokens: usage?.completion_tokens ?? 0,
})

const messageId = () => `msg_${Date.now().toString(36)}`

const errorMessage = (error: unknown): string => {
  if (typeof error === 'string') {
    return error
  }
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message
  }
  return 'OpenAI 兼容服务返回了错误'
}

const readErrorResponse = async (response: Response): Promise<ApiError> => {
  const text = await response.text().catch(() => '')
  let message = text || response.statusText
  try {
    const payload: unknown = JSON.parse(text)
    if (isRecord(payload) && payload.error !== undefined) {
      message = errorMessage(payload.error)
    }
  } catch {
    // 非 JSON 响应体直接展示原文
  }
  return new ApiError('http', message, response.status)
}

type OpenAIStreamOptions = {
  apiKey: string
  baseUrl: string
  body: CreateMessageRequest
  signal: AbortSignal
  resolveImage?: OpenAIResolveImage
}

/**
 * 浏览器直连 OpenAI 兼容的 /chat/completions，并把响应重新产出为前端使用的
 * Anthropic Messages 事件序列。这样上层会话、消息分支和停止生成逻辑都不需要区分协议。
 */
export async function* streamOpenAICompatible({
  apiKey,
  baseUrl,
  body,
  signal,
  resolveImage,
}: OpenAIStreamOptions): AsyncGenerator<MessageStreamEvent> {
  const request = await toOpenAIRequest(body, resolveImage)
  let response: Response
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(request),
      signal,
    })
  } catch (error) {
    if (signal.aborted) {
      throw error
    }
    throw new ApiError('network', error instanceof Error ? error.message : String(error))
  }
  if (!response.ok) {
    throw await readErrorResponse(response)
  }

  const contentType = response.headers.get('Content-Type') ?? ''
  if (contentType.includes('application/json')) {
    const payload: unknown = await response.json()
    if (isRecord(payload) && payload.error !== undefined) {
      throw new ApiError('stream', errorMessage(payload.error))
    }
    if (!isRecord(payload)) {
      throw new ApiError('protocol', 'OpenAI 兼容服务返回了无法识别的响应')
    }
    const choice = Array.isArray(payload.choices)
      ? (payload.choices[0] as Record<string, unknown> | undefined)
      : undefined
    const message = isRecord(choice?.message) ? choice.message : undefined
    const text = typeof message?.content === 'string' ? message.content : ''
    const thinking =
      typeof message?.reasoning_content === 'string'
        ? message.reasoning_content
        : typeof message?.reasoning === 'string'
          ? message.reasoning
          : ''
    if (!text && !thinking) {
      throw new ApiError('stream', '服务商返回了空响应，请检查模型名称或接口兼容性')
    }
    yield {
      type: 'message_start',
      message: {
        id: messageId(),
        model: body.model,
        usage: toUsage(payload.usage as OpenAIUsage | undefined),
      },
    }
    let index = 0
    if (thinking) {
      yield {
        type: 'content_block_start',
        index,
        content_block: { type: 'thinking', thinking: '', signature: '' },
      }
      yield {
        type: 'content_block_delta',
        index,
        delta: { type: 'thinking_delta', thinking },
      }
      yield { type: 'content_block_stop', index }
      index++
    }
    if (text) {
      yield { type: 'content_block_start', index, content_block: { type: 'text', text: '' } }
      yield { type: 'content_block_delta', index, delta: { type: 'text_delta', text } }
      yield { type: 'content_block_stop', index }
    }
    yield {
      type: 'message_delta',
      delta: {
        stop_reason: mapStopReason(
          typeof choice?.finish_reason === 'string' ? choice.finish_reason : undefined
        ),
        stop_sequence: null,
      },
      usage: toUsage(payload.usage as OpenAIUsage | undefined),
    }
    yield { type: 'message_stop' }
    return
  }

  if (!response.body) {
    throw new ApiError('protocol', 'OpenAI 兼容服务返回了空响应体')
  }

  let started = false
  let active: { kind: 'text' | 'thinking'; index: number } | null = null
  let nextIndex = 0
  let finishReason: string | null | undefined
  let usage: MessageUsage | null = null
  let sawContent = false
  let sawDone = false

  const closeActive = (): MessageStreamEvent[] => {
    if (!active) {
      return []
    }
    const event: MessageStreamEvent = { type: 'content_block_stop', index: active.index }
    active = null
    return [event]
  }

  const start = (): MessageStreamEvent => {
    started = true
    return {
      type: 'message_start',
      message: { id: messageId(), model: body.model, usage: toUsage(null) },
    }
  }

  for await (const { data } of readServerSentEvents(response.body, signal)) {
    if (data.trim() === '[DONE]') {
      sawDone = true
      break
    }
    let chunk: OpenAIChunk
    try {
      chunk = JSON.parse(data) as OpenAIChunk
    } catch {
      continue
    }
    if (chunk.error !== undefined) {
      throw new ApiError('stream', errorMessage(chunk.error))
    }
    if (chunk.usage) {
      usage = toUsage(chunk.usage)
    }
    const choice = chunk.choices?.[0]
    if (!choice) {
      continue
    }
    if (!started) {
      yield start()
    }
    if (choice.finish_reason) {
      finishReason = choice.finish_reason
    }
    const thinking =
      typeof choice.delta?.reasoning_content === 'string'
        ? choice.delta.reasoning_content
        : typeof choice.delta?.reasoning === 'string'
          ? choice.delta.reasoning
          : ''
    if (thinking) {
      sawContent = true
      if (active?.kind !== 'thinking') {
        for (const event of closeActive()) {
          yield event
        }
        active = { kind: 'thinking', index: nextIndex++ }
        yield {
          type: 'content_block_start',
          index: active.index,
          content_block: { type: 'thinking', thinking: '', signature: '' },
        }
      }
      yield {
        type: 'content_block_delta',
        index: active.index,
        delta: { type: 'thinking_delta', thinking },
      }
    }
    const text = typeof choice.delta?.content === 'string' ? choice.delta.content : ''
    if (text) {
      sawContent = true
      if (active?.kind !== 'text') {
        for (const event of closeActive()) {
          yield event
        }
        active = { kind: 'text', index: nextIndex++ }
        yield {
          type: 'content_block_start',
          index: active.index,
          content_block: { type: 'text', text: '' },
        }
      }
      yield {
        type: 'content_block_delta',
        index: active.index,
        delta: { type: 'text_delta', text },
      }
    }
  }

  if (!sawContent) {
    throw new ApiError(
      'stream',
      sawDone || finishReason
        ? '服务商返回了空响应，请检查模型名称或接口兼容性'
        : '服务商没有返回任何内容，请检查接口地址、模型名称和跨域设置'
    )
  }
  if (!started) {
    yield start()
  }
  for (const event of closeActive()) {
    yield event
  }
  yield {
    type: 'message_delta',
    delta: { stop_reason: mapStopReason(finishReason), stop_sequence: null },
    usage: usage ?? toUsage(null),
  }
  yield { type: 'message_stop' }
}
