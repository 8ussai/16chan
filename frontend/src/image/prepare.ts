import { ApiError } from '../api/client.ts'

const MAX_SIDE = 1600
const MAX_SIZE = 2 * 1024 * 1024 // the server refuses more
const QUALITIES = [0.9, 0.75, 0.6, 0.4]

/**
 * Turns any picture the browser can open into a small JPEG.
 * Drawing it again also removes the location that phones save inside the file.
 */
export async function preparePicture(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()

    const canvas = drawPicture(image)
    let picture = await toJpeg(canvas, QUALITIES[0])
    for (const quality of QUALITIES.slice(1)) {
      if (picture.size <= MAX_SIZE) break
      picture = await toJpeg(canvas, quality)
    }
    return picture
  } catch {
    throw new ApiError('invalid_image', 0)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The browser already turned the picture the right way, so its size here is the size people see. */
function drawPicture(image: HTMLImageElement): HTMLCanvasElement {
  const { width, height } = fitSize(image.naturalWidth, image.naturalHeight)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const context = canvas.getContext('2d')
  if (!context) throw new Error('no canvas')
  // JPEG has no transparent parts, and they become black without this.
  context.fillStyle = 'white'
  context.fillRect(0, 0, width, height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, width, height)
  return canvas
}

/** Makes a big picture smaller with the same shape. A small one stays as it is. */
export function fitSize(width: number, height: number): { width: number; height: number } {
  if (width < 1 || height < 1) throw new Error('empty picture')
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/jpeg', quality)
  })
}
