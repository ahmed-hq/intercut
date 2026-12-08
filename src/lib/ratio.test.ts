import { describe, expect, it } from 'vitest'
import { RATIOS, aspect, fitInside, formatFrameSize, frameSize } from './ratio.ts'

describe('aspect', () => {
  it('is width over height', () => {
    expect(aspect('16:9')).toBeCloseTo(16 / 9, 10)
    expect(aspect('1:1')).toBe(1)
    expect(aspect('9:16')).toBeCloseTo(9 / 16, 10)
  })
})

describe('frameSize', () => {
  it('puts the short edge at 1080, giving the standard social sizes', () => {
    expect(frameSize('9:16')).toEqual({ width: 1080, height: 1920 })
    expect(frameSize('4:5')).toEqual({ width: 1080, height: 1350 })
    expect(frameSize('1:1')).toEqual({ width: 1080, height: 1080 })
    expect(frameSize('4:3')).toEqual({ width: 1440, height: 1080 })
    expect(frameSize('16:9')).toEqual({ width: 1920, height: 1080 })
  })

  it('formats the size the way the rail tooltip shows it', () => {
    // The Figma tooltip reads "4:3  1440 × 1080".
    expect(formatFrameSize('4:3')).toBe('1440 × 1080')
  })

  it('always returns even dimensions, which H.264 requires', () => {
    for (const ratio of RATIOS) {
      const { width, height } = frameSize(ratio)
      expect(width % 2).toBe(0)
      expect(height % 2).toBe(0)
    }
  })
})

describe('fitInside', () => {
  it('fits by height when there is room', () => {
    expect(fitInside('1:1', { width: 900, height: 540 })).toEqual({ width: 540, height: 540 })
  })

  it('fits by width when the shape is too wide', () => {
    const { width, height } = fitInside('16:9', { width: 600, height: 540 })
    expect(width).toBe(600)
    expect(height).toBeCloseTo(600 / (16 / 9), 10)
  })
})
