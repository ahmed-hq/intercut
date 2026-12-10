import { describe, expect, it, vi, afterEach } from 'vitest'
import {
  CLIP_IMAGE_HEIGHT,
  clampDevicePixelRatio,
  generateThumbnail,
  thumbnailHeight,
} from './thumbnail.ts'

afterEach(() => vi.unstubAllGlobals())

describe('clampDevicePixelRatio', () => {
  it('passes typical ratios through', () => {
    expect(clampDevicePixelRatio(1)).toBe(1)
    expect(clampDevicePixelRatio(2)).toBe(2)
  })

  it('clamps to [1, 3]', () => {
    expect(clampDevicePixelRatio(0.5)).toBe(1)
    expect(clampDevicePixelRatio(5)).toBe(3)
  })

  it('falls back to 1 for a missing or invalid value', () => {
    expect(clampDevicePixelRatio(0)).toBe(1)
    expect(clampDevicePixelRatio(NaN)).toBe(1)
    expect(clampDevicePixelRatio(-2)).toBe(1)
  })
})

describe('thumbnailHeight', () => {
  it('scales the clip image height by the clamped device pixel ratio', () => {
    expect(thumbnailHeight(1)).toBe(CLIP_IMAGE_HEIGHT)
    expect(thumbnailHeight(2)).toBe(CLIP_IMAGE_HEIGHT * 2)
    expect(thumbnailHeight(10)).toBe(CLIP_IMAGE_HEIGHT * 3)
  })
})

describe('generateThumbnail', () => {
  it('downscales to the target height, preserving aspect, and returns an object URL', async () => {
    let closed = false
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 4000, height: 2000, close: () => { closed = true } }),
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
          return {
            drawImage: (_: unknown, __: number, ___: number, w: number, h: number) => {
              drawnWidth = w
              drawnHeight = h
            },
          }
        }
        convertToBlob() {
          return Promise.resolve(new Blob())
        }
      },
    )
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:thumb-1' })

    const result = await generateThumbnail({} as File, 300)

    expect(result).toBe('blob:thumb-1')
    expect(drawnHeight).toBe(300)
    expect(drawnWidth).toBe(600) // 4000x2000 scaled to height 300 keeps the 2:1 aspect
    expect(closed).toBe(true)
  })

  it('never upscales an image smaller than the target height', async () => {
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 100, height: 50, close: () => {} }),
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
          return {
            drawImage: (_: unknown, __: number, ___: number, w: number, h: number) => {
              drawnWidth = w
              drawnHeight = h
            },
          }
        }
        convertToBlob() {
          return Promise.resolve(new Blob())
        }
      },
    )
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:thumb-2' })

    await generateThumbnail({} as File, 300)

    expect(drawnHeight).toBe(50)
    expect(drawnWidth).toBe(100)
  })

  it('resolves to undefined if decoding fails, instead of throwing', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('corrupt')))
    await expect(generateThumbnail({} as File)).resolves.toBeUndefined()
  })
})
