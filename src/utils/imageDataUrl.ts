import { getAbortReason, throwIfAborted } from './abort.js'

/**
 * OpenAI 视觉模型内部会把图片缩到约 768 短边、2048 以内再切块，原图传 4096 长边只会
 * 增加上传体积和模型解析时间。这里统一缩到 1280 长边并转成 JPEG（白底，质量 0.86），
 * 对截图和照片都足够清晰，同时通常能明显减小 data URL 体积。
 */
const INLINE_IMAGE_MAX_EDGE = 1280
const INLINE_IMAGE_QUALITY = 0.86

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

const readImage = async (file: File, signal?: AbortSignal) => {
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    throwIfAborted(signal)
    image.src = url
    await image.decode()
    throwIfAborted(signal)
    return { image, width: image.naturalWidth, height: image.naturalHeight }
  } finally {
    URL.revokeObjectURL(url)
  }
}

const encodeJpeg = (image: HTMLImageElement, width: number, height: number): Promise<Blob | null> =>
  new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    try {
      const context = canvas.getContext('2d')
      if (!context) {
        resolve(null)
        return
      }
      // 透明 PNG 转 JPEG 时填白底，避免透明区域变成黑块影响识别。
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, width, height)
      context.drawImage(image, 0, 0, width, height)
      canvas.toBlob(
        (blob) => {
          canvas.width = canvas.height = 0
          resolve(blob)
        },
        'image/jpeg',
        INLINE_IMAGE_QUALITY
      )
    } catch (error) {
      canvas.width = canvas.height = 0
      reject(error)
    }
  })

/**
 * 把本地图片转成 OpenAI 兼容服务可接收的 data URL：缩到快速识图的尺寸并压成 JPEG。
 * 浏览器无法解码/编码时退回原图，由服务商校验格式。
 */
export const imageBlobToDataUrl = async (
  blob: Blob,
  options: { mimeType?: string; signal?: AbortSignal } = {}
): Promise<string> => {
  const { mimeType, signal } = options
  throwIfAborted(signal)
  const type = blob.type || mimeType || 'image/png'
  const original = new File([blob], 'image', { type })
  try {
    const { image, width, height } = await readImage(original, signal)
    if (!width || !height) {
      throw new Error('Cannot read image dimensions')
    }
    const scale = Math.min(1, INLINE_IMAGE_MAX_EDGE / Math.max(width, height))
    const targetWidth = Math.max(1, Math.round(width * scale))
    const targetHeight = Math.max(1, Math.round(height * scale))
    const encoded = await encodeJpeg(image, targetWidth, targetHeight)
    throwIfAborted(signal)
    if (!encoded) {
      throw new Error('Cannot encode image')
    }
    return await readAsDataUrl(encoded, signal)
  } catch {
    throwIfAborted(signal)
    return readAsDataUrl(original, signal)
  }
}
