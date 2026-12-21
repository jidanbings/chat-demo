import { getAbortReason, throwIfAborted } from './abort.js'
import { resizeUploadImage } from './resizeUploadImage.js'

const readAsDataUrl = (blob: Blob, signal?: AbortSignal): Promise<string> => {
  throwIfAborted(signal)
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort)
    }
    const onAbort = () => {
      reader.abort()
    }
    reader.onload = () => {
      cleanup()
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Cannot encode image'))
      }
    }
    reader.onerror = () => {
      cleanup()
      reject(reader.error ?? new Error('Cannot read image'))
    }
    reader.onabort = () => {
      cleanup()
      reject(
        signal
          ? getAbortReason(signal)
          : new DOMException('The operation was aborted.', 'AbortError')
      )
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    reader.readAsDataURL(blob)
  })
}

/**
 * 把本地图片转成 OpenAI 兼容服务可接收的 data URL。
 * 与 Files API 上传一样先按长边上限缩小；解码失败时退回原图，由服务商校验格式。
 */
export const imageBlobToDataUrl = async (
  blob: Blob,
  options: { mimeType?: string; signal?: AbortSignal } = {}
): Promise<string> => {
  const { mimeType, signal } = options
  throwIfAborted(signal)
  const type = blob.type || mimeType || 'image/png'
  const original = new File([blob], 'image', { type })
  let image = original
  try {
    image = await resizeUploadImage(original, signal)
  } catch {
    throwIfAborted(signal)
  }
  throwIfAborted(signal)
  return readAsDataUrl(image, signal)
}
