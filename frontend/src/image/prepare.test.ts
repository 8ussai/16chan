import { beforeEach, expect, test, vi } from 'vitest'
import { fitSize, preparePicture } from './prepare.ts'

const MB = 1024 * 1024

/** jsdom can't open or draw pictures, so this gives the size of the JPEG for each quality. */
function fakeCanvas(sizes: number[]) {
  const qualities: unknown[] = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect() {}, drawImage() {} } as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type, quality) => {
    qualities.push(quality)
    done({ size: sizes[qualities.length - 1], type } as Blob)
  })
  return qualities
}

beforeEach(() => {
  HTMLImageElement.prototype.decode = async () => {}
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(4000)
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(3000)
})

test.each([
  [4000, 3000, 1600, 1200],
  [3000, 4000, 1200, 1600],
  [1600, 900, 1600, 900],
  [40, 30, 40, 30],
  [10000, 2, 1600, 1],
])('%i x %i becomes %i x %i', (width, height, newWidth, newHeight) => {
  expect(fitSize(width, height)).toEqual({ width: newWidth, height: newHeight })
})

test('a small JPEG is made once, in good quality', async () => {
  const qualities = fakeCanvas([MB])
  await expect(preparePicture(new Blob())).resolves.toMatchObject({ size: MB, type: 'image/jpeg' })
  expect(qualities).toEqual([0.9])
})

test('lowers the quality until the picture is 2 MB or less', async () => {
  const qualities = fakeCanvas([3 * MB, 2 * MB + 1, 2 * MB])
  await expect(preparePicture(new Blob())).resolves.toMatchObject({ size: 2 * MB })
  expect(qualities).toEqual([0.9, 0.75, 0.6])
})

test('a file that is not a picture gets a clear error', async () => {
  HTMLImageElement.prototype.decode = async () => {
    throw new DOMException('The source image cannot be decoded.', 'EncodingError')
  }
  await expect(preparePicture(new Blob(['text']))).rejects.toMatchObject({ code: 'invalid_image' })
})
