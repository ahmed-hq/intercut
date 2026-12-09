import { describe, expect, it } from 'vitest'
import { frameRects } from './frame.ts'
import { RATIOS, frameSize } from './ratio.ts'

const LANDSCAPE = { width: 1600, height: 900 } // 16:9
const PORTRAIT = { width: 900, height: 1600 } // 9:16
const SQUARE = { width: 1000, height: 1000 } // 1:1
const IMAGES = [LANDSCAPE, PORTRAIT, SQUARE]

describe('frameRects fill (cover)', () => {
  it('always fills the whole output, no letterbox', () => {
    for (const ratio of RATIOS) {
      const output = frameSize(ratio)
      for (const image of IMAGES) {
        const { dest } = frameRects(image, output, 'fill')
        expect(dest).toEqual({ x: 0, y: 0, width: output.width, height: output.height })
      }
    }
  })

  it('crops the source to the output aspect, centered, never upscaling past the image', () => {
    for (const ratio of RATIOS) {
      const output = frameSize(ratio)
      for (const image of IMAGES) {
        const { source } = frameRects(image, output, 'fill')
        expect(source.width).toBeLessThanOrEqual(image.width)
        expect(source.height).toBeLessThanOrEqual(image.height)
        expect(source.width / source.height).toBeCloseTo(output.width / output.height, 5)
        expect(source.x).toBeCloseTo((image.width - source.width) / 2, 5)
        expect(source.y).toBeCloseTo((image.height - source.height) / 2, 5)
      }
    }
  })

  it('crops a landscape image into 9:16 by width, keeping full height', () => {
    const output = frameSize('9:16')
    const { source } = frameRects(LANDSCAPE, output, 'fill')
    expect(source.height).toBe(LANDSCAPE.height)
    expect(source.width).toBeLessThan(LANDSCAPE.width)
  })

  it('crops a portrait image into 16:9 by height, keeping full width', () => {
    const output = frameSize('16:9')
    const { source } = frameRects(PORTRAIT, output, 'fill')
    expect(source.width).toBe(PORTRAIT.width)
    expect(source.height).toBeLessThan(PORTRAIT.height)
  })

  it('does not crop when the image aspect already matches the output', () => {
    const { source } = frameRects(LANDSCAPE, frameSize('16:9'), 'fill')
    expect(source).toEqual({ x: 0, y: 0, width: LANDSCAPE.width, height: LANDSCAPE.height })
  })
})

describe('frameRects fit (contain)', () => {
  it('always uses the whole source image, no crop', () => {
    for (const ratio of RATIOS) {
      const output = frameSize(ratio)
      for (const image of IMAGES) {
        const { source } = frameRects(image, output, 'fit')
        expect(source).toEqual({ x: 0, y: 0, width: image.width, height: image.height })
      }
    }
  })

  it('letterboxes the dest to the image aspect, centered, never exceeding the output', () => {
    for (const ratio of RATIOS) {
      const output = frameSize(ratio)
      for (const image of IMAGES) {
        const { dest } = frameRects(image, output, 'fit')
        expect(dest.width).toBeLessThanOrEqual(output.width)
        expect(dest.height).toBeLessThanOrEqual(output.height)
        expect(dest.width / dest.height).toBeCloseTo(image.width / image.height, 5)
        expect(dest.x).toBeCloseTo((output.width - dest.width) / 2, 5)
        expect(dest.y).toBeCloseTo((output.height - dest.height) / 2, 5)
      }
    }
  })

  it('pillarboxes a portrait image into 16:9 (bars left/right)', () => {
    const output = frameSize('16:9')
    const { dest } = frameRects(PORTRAIT, output, 'fit')
    expect(dest.height).toBe(output.height)
    expect(dest.width).toBeLessThan(output.width)
  })

  it('letterboxes a landscape image into 9:16 (bars top/bottom)', () => {
    const output = frameSize('9:16')
    const { dest } = frameRects(LANDSCAPE, output, 'fit')
    expect(dest.width).toBe(output.width)
    expect(dest.height).toBeLessThan(output.height)
  })

  it('fills edge-to-edge when the image aspect already matches the output', () => {
    const { dest } = frameRects(SQUARE, frameSize('1:1'), 'fit')
    expect(dest).toEqual({
      x: 0,
      y: 0,
      width: frameSize('1:1').width,
      height: frameSize('1:1').height,
    })
  })
})
