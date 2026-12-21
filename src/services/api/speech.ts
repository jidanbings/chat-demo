import { useSettings } from '../settings.js'
import { ApiError } from './apiError.js'
import { request } from './client.js'
import { DEFAULT_TRANSCRIBE_MODEL } from './endpoint.js'

/**
 * 语音接口：
 * - ASR：POST /v1/tools/asr，multipart 上传 WAV / Ogg Opus，一次返回全文
 * - TTS：POST /v1/tools/tts，返回音频字节流（产出首帧后即返回 200）
 * 鉴权都用 Authorization: Bearer。
 */
const toolsBaseUrl = (): string => {
  const { apiBaseUrl, apiProtocol } = useSettings.getState()
  if (apiProtocol === 'openai') {
    throw new ApiError('http', { key: 'openAICompatibleUnsupported' }, 400)
  }
  return `${apiBaseUrl.replace(/\/+$/, '')}/v1/tools`
}

const parseTranscription = (raw: string, allowPlainText: boolean): string => {
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    // 部分 OpenAI 兼容服务不返回 JSON，而是直接返回纯文本转写结果。
    const text = raw.trim()
    if (allowPlainText && text && !text.startsWith('<')) {
      return text
    }
    throw new ApiError('protocol', raw)
  }
  if (
    typeof body === 'object' &&
    body !== null &&
    'text' in body &&
    typeof body.text === 'string'
  ) {
    return body.text
  }
  throw new ApiError('protocol', raw)
}

export type TtsVoice = 'stella' | 'tide'

/** TTS 输出的裸 PCM 参数：24kHz、单声道、16-bit 小端 */
export const TTS_SAMPLE_RATE = 24000

/** 语音识别：audio 为 WAV（单声道 16-bit PCM）或 Ogg Opus，时长不超过 120 秒、大小不超过 8 MiB */
export const transcribe = async (
  apiKey: string,
  audio: Blob,
  signal?: AbortSignal
): Promise<string> => {
  const { apiBaseUrl, apiProtocol, apiTranscribeModel } = useSettings.getState()
  if (apiProtocol === 'openai') {
    // OpenAI 兼容的语音转写接口：POST {base}/audio/transcriptions，multipart 上传音频。
    const form = new FormData()
    form.append('file', audio, 'recording.wav')
    form.append('model', apiTranscribeModel.trim() || DEFAULT_TRANSCRIBE_MODEL)
    const response = await request(`${apiBaseUrl.replace(/\/+$/, '')}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal,
    })
    return parseTranscription(await response.text(), true)
  }
  const form = new FormData()
  form.append('file', audio, 'recording.wav')
  const response = await request(`${toolsBaseUrl()}/asr`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal,
  })
  return parseTranscription(await response.text(), false)
}

/** 语音合成：返回裸 PCM 字节流；服务端默认过滤代码块、表格、引用标记与长公式 */
export const synthesize = async (
  apiKey: string,
  text: string,
  voice: TtsVoice,
  signal: AbortSignal
): Promise<ReadableStream<Uint8Array>> => {
  const response = await request(`${toolsBaseUrl()}/tts`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice_id: voice, format: 'pcm', filter_markdown: true }),
    signal,
  })
  if (!response.body) {
    throw new ApiError('protocol', await response.text())
  }
  return response.body
}
