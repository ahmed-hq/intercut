import { describe, expect, it, vi, afterEach } from 'vitest'
import { generateThumbnail, THUMB_MAX_EDGE } from './thumbnail.ts'

afterEach(() => vi.unstubAllGlobals())

describe('generateThumbnail', () => {
  it('downscales to the max edge and returns an object URL', async () => {
    let closed = false
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 4000, height: 3000, close: () => { closed = true } }),
    )
    let drawnWidth = 0
    let drawnHeight = 0
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        width: number
        height: number
        constructor(w: number, h: number) {
          this.width = w
          this.height = h
        }
        getContext() {
          return { drawImage: (_: unknown, __: number, ___: number, w: number, h: number) => {
            drawnWidth = w
            drawnHeight = h
          } }
        }
        convertToBlob() {
          return Promise.resolve(new Blob())
        }
      },
    )
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:thumb-1' })

    const result = await generateThumbnail({} as File)

    expect(result).toBe('blob:thumb-1')
    expect(Math.max(drawnWidth, drawnHeight)).toBe(THUMB_MAX_EDGE)
    expect(closed).toBe(true)
  })

  it('resolves to undefined if decoding fails, instead of throwing', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('corrupt')))
    await expect(generateThumbnail({} as File)).resolves.toBeUndefined()
  })
})
