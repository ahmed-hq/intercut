import { describe, expect, it } from 'vitest'
import {
  BACKDROP_OVERLAY_OPACITY,
  BACKDROP_OVERSCALE,
  backdropBlurPx,
  backdropDownscaleFactor,
  backdropFilter,
} from './backdrop.ts'

describe('backdropBlurPx', () => {
  it('is ~50px at a 1080 short edge', () => {
    expect(backdropBlurPx(1080)).toBeCloseTo(50, 5)
  })

  it('scales linearly with the short edge', () => {
    expect(backdropBlurPx(2160)).toBeCloseTo(100, 5)
    expect(backdropBlurPx(540)).toBeCloseTo(25, 5)
  })
})

describe('backdropFilter', () => {
  it('combines blur and a darkening brightness in one filter string', () => {
    expect(backdropFilter(1080)).toBe(`blur(${backdropBlurPx(1080)}px) brightness(${1 - BACKDROP_OVERLAY_OPACITY})`)
  })

  it('brightness reflects the overlay opacity constant', () => {
    expect(backdropFilter(1080)).toContain('brightness(0.75)')
  })
})

describe('BACKDROP_OVERSCALE', () => {
  it('is a modest upscale, not a dramatic one', () => {
    expect(BACKDROP_OVERSCALE).toBeGreaterThan(1)
    expect(BACKDROP_OVERSCALE).toBeLessThan(1.3)
  })
})

describe('backdropDownscaleFactor', () => {
  it('is never less than 1 (never upscales before the blur pass)', () => {
    expect(backdropDownscaleFactor(0)).toBeGreaterThanOrEqual(1)
    expect(backdropDownscaleFactor(10)).toBeGreaterThanOrEqual(1)
  })

  it('grows with the short edge, matching the blur radius', () => {
    expect(backdropDownscaleFactor(2160)).toBeGreaterThan(backdropDownscaleFactor(1080))
  })
})
