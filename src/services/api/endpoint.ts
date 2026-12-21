/** 访客可选的接口协议：DeepSeek 的 Anthropic 兼容接口，或通用的 OpenAI Chat Completions。 */
export type ApiProtocol = 'deepseek' | 'openai'

/** 默认接口地址由构建配置注入，运行时可在设置中修改。 */
export const DEFAULT_API_BASE_URL = __API_ORIGIN__.replace(/\/+$/, '')
export const DEFAULT_API_MODEL = 'deepseek-flash'
/** OpenAI 兼容模式下语音识别接口的默认模型，可在 API 设置中修改。 */
export const DEFAULT_TRANSCRIBE_MODEL = 'whisper-1'

const SCHEME = /^[a-z][a-z\d+.-]*:\/\//i

const stripSuffix = (pathname: string, suffixes: string[]): string => {
  const lower = pathname.toLowerCase()
  for (const suffix of suffixes) {
    if (lower.endsWith(suffix)) {
      return pathname.slice(0, -suffix.length)
    }
  }
  return pathname
}

/**
 * 把访客填写的地址归一化成接口根地址，便于直接拼接各端点。
 *
 * - 只接受 http(s)，不接受账号密码、查询参数和锚点。
 * - 兼容粘贴完整端点（如 .../anthropic/v1/messages 或 .../chat/completions）。
 * - DeepSeek 兼容接口统一使用「根地址 + /anthropic/v1」；OpenAI 兼容接口的根地址需包含版本段，
 *   只填域名时自动补 /v1。
 * - 无法识别时返回 null，由表单显示错误。
 */
export const normalizeApiBaseUrl = (value: string, protocol: ApiProtocol): string | null => {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }
  let url: URL
  try {
    url = new URL(SCHEME.test(trimmed) ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return null
  }
  if (url.username || url.password || url.search || url.hash) {
    return null
  }

  let pathname = url.pathname.replace(/\/+$/, '')
  if (protocol === 'deepseek') {
    pathname = stripSuffix(pathname, [
      '/anthropic/v1/messages',
      '/anthropic/v1',
      '/anthropic',
      '/v1/messages',
    ])
    // 官方也把 https://api.deepseek.com/v1 作为 Base URL，这里去掉版本段以复用同一套 Anthropic 端点。
    pathname = stripSuffix(pathname, ['/v1'])
  } else {
    pathname = stripSuffix(pathname, ['/chat/completions'])
    if (pathname === '' || pathname === '/') {
      pathname = '/v1'
    }
  }

  pathname = pathname.replace(/\/+$/, '')
  url.pathname = pathname || '/'
  const normalized = url.toString()
  return normalized.endsWith('/') ? normalized.slice(0, -1) : normalized
}
