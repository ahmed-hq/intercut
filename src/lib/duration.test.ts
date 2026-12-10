import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DURATION,
  EXPORT_FPS,
  MAX_DURATION,
  MIN_DURATION,
  clipIndexAt,
  formatDuration,
  formatTimecode,
  framesFor,
  hasOverrides,
  parseOverrideInput,
  resolveDuration,
  roundToFrames,
  snapToFrame,
  startTimes,
  totalDuration,
  totalFrames,
} from './duration.ts'

const clip = (override?: number) => (override === undefined ? {} : { override })

describe('roundToFrames', () => {
  it('leaves frame-aligned durations alone', () => {
    expect(roundToFrames(0.6)).toBeCloseTo(0.6, 10)
    expect(roundToFrames(1)).toBe(1)
  })

  it('snaps to the nearest whole frame at 30 fps', () => {
    // 0.61s is 18.3 frames -> 18 frames -> 0.6s
    expect(framesFor(0.61)).toBe(18)
    // 0.62s is 18.6 frames -> 19 frames
    expect(framesFor(0.62)).toBe(19)
    expect(roundToFrames(0.62)).toBeCloseTo(19 / EXPORT_FPS, 10)
  })

  it('never returns less than one frame', () => {
    expect(roundToFrames(0)).toBe(MIN_DURATION)
    expect(roundToFrames(-5)).toBe(MIN_DURATION)
    expect(roundToFrames(0.001)).toBe(MIN_DURATION)
    expect(framesFor(0)).toBe(1)
  })

  it('clamps to the maximum', () => {
    expect(roundToFrames(999)).toBe(MAX_DURATION)
  })

  it('falls back to one frame for non-finite input', () => {
    expect(roundToFrames(Number.NaN)).toBe(MIN_DURATION)
    expect(roundToFrames(Number.POSITIVE_INFINITY)).toBe(MIN_DURATION)
  })
})

describe('snapToFrame', () => {
  it('snaps to the nearest whole frame at 30 fps', () => {
    expect(snapToFrame(0.61)).toBeCloseTo(0.6, 10)
    expect(snapToFrame(0.62)).toBeCloseTo(19 / EXPORT_FPS, 10)
  })

  it('never clamps to MAX_DURATION, unlike roundToFrames', () => {
    expect(snapToFrame(42)).toBeCloseTo(42, 10)
    expect(roundToFrames(42)).toBe(MAX_DURATION)
  })

  it('never goes negative', () => {
    expect(snapToFrame(-5)).toBe(0)
  })

  it('falls back to zero for non-finite input', () => {
    expect(snapToFrame(Number.NaN)).toBe(0)
    expect(snapToFrame(Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('resolveDuration', () => {
  it('uses the global default when there is no override', () => {
    expect(resolveDuration(clip(), DEFAULT_DURATION)).toBeCloseTo(0.6, 10)
    expect(resolveDuration(clip(), 1.5)).toBeCloseTo(1.5, 10)
  })

  it('prefers the override over the default', () => {
    expect(resolveDuration(clip(2), DEFAULT_DURATION)).toBe(2)
  })

  it('frame-aligns both the override and the default', () => {
    expect(framesFor(resolveDuration(clip(0.61), DEFAULT_DURATION))).toBe(18)
    expect(framesFor(resolveDuration(clip(), 0.61))).toBe(18)
  })

  it('treats an explicitly undefined override as absent', () => {
    expect(resolveDuration({ override: undefined }, 0.9)).toBeCloseTo(0.9, 10)
  })
})

describe('totalDuration', () => {
  it('is zero for an empty slideshow', () => {
    expect(totalDuration([], DEFAULT_DURATION)).toBe(0)
    expect(totalFrames([], DEFAULT_DURATION)).toBe(0)
  })

  it('sums defaults', () => {
    // 7 clips at 0.6s = 4.2s, the number the timeline header shows.
    const clips = Array.from({ length: 7 }, () => clip())
    expect(totalDuration(clips, DEFAULT_DURATION)).toBeCloseTo(4.2, 10)
    expect(totalFrames(clips, DEFAULT_DURATION)).toBe(7 * 18)
  })

  it('mixes defaults and overrides', () => {
    const clips = [clip(), clip(2), clip(), clip(0.1)]
    expect(totalDuration(clips, DEFAULT_DURATION)).toBeCloseTo(0.6 + 2 + 0.6 + 0.1, 10)
  })

  it('counts whole frames, so it never drifts from the exported file', () => {
    // Ten clips at 0.61s each: every one is 18 frames, not 18.3.
    const clips = Array.from({ length: 10 }, () => clip(0.61))
    expect(totalFrames(clips, DEFAULT_DURATION)).toBe(180)
    expect(totalDuration(clips, DEFAULT_DURATION)).toBeCloseTo(6, 10)
  })

  it('changing the default leaves overridden clips untouched', () => {
    const clips = [clip(), clip(2)]
    expect(totalDuration(clips, 0.6)).toBeCloseTo(2.6, 10)
    expect(totalDuration(clips, 1)).toBeCloseTo(3, 10)
  })
})

describe('startTimes', () => {
  it('is empty for no clips', () => {
    expect(startTimes([], DEFAULT_DURATION)).toEqual([])
  })

  it('accumulates resolved durations and starts at zero', () => {
    const starts = startTimes([clip(), clip(2), clip()], DEFAULT_DURATION)
    expect(starts).toHaveLength(3)
    expect(starts[0]).toBe(0)
    expect(starts[1]).toBeCloseTo(0.6, 10)
    expect(starts[2]).toBeCloseTo(2.6, 10)
  })
})

describe('clipIndexAt', () => {
  const clips = [clip(), clip(2), clip()] // 0.6 | 2 | 0.6

  it('is -1 with no clips', () => {
    expect(clipIndexAt([], DEFAULT_DURATION, 0)).toBe(-1)
  })

  it('finds the clip on screen', () => {
    expect(clipIndexAt(clips, DEFAULT_DURATION, 0)).toBe(0)
    expect(clipIndexAt(clips, DEFAULT_DURATION, 0.59)).toBe(0)
    expect(clipIndexAt(clips, DEFAULT_DURATION, 1)).toBe(1)
    expect(clipIndexAt(clips, DEFAULT_DURATION, 2.7)).toBe(2)
  })

  it('a boundary belongs to the clip that starts there', () => {
    expect(clipIndexAt(clips, DEFAULT_DURATION, 0.6)).toBe(1)
    expect(clipIndexAt(clips, DEFAULT_DURATION, 2.6)).toBe(2)
  })

  it('holds the last clip past the end', () => {
    expect(clipIndexAt(clips, DEFAULT_DURATION, 99)).toBe(2)
  })
})

describe('hasOverrides', () => {
  it('is false when every clip follows the default', () => {
    expect(hasOverrides([])).toBe(false)
    expect(hasOverrides([clip(), clip()])).toBe(false)
  })

  it('is true as soon as one clip is custom', () => {
    expect(hasOverrides([clip(), clip(1.2)])).toBe(true)
  })
})

describe('parseOverrideInput', () => {
  it('clears on an empty string', () => {
    expect(parseOverrideInput('')).toBeUndefined()
    expect(parseOverrideInput('   ')).toBeUndefined()
  })

  it('clears on the word "default", any case or whitespace', () => {
    expect(parseOverrideInput('default')).toBeUndefined()
    expect(parseOverrideInput('  Default ')).toBeUndefined()
    expect(parseOverrideInput('DEFAULT')).toBeUndefined()
  })

  it('parses a plain number as seconds', () => {
    expect(parseOverrideInput('1.5')).toBe(1.5)
    expect(parseOverrideInput('  2 ')).toBe(2)
  })

  it('rejects non-numeric input', () => {
    expect(parseOverrideInput('abc')).toBe(false)
    expect(parseOverrideInput('1.5s')).toBe(false)
  })

  it('rejects negative or non-finite input', () => {
    expect(parseOverrideInput('-1')).toBe(false)
    expect(parseOverrideInput('NaN')).toBe(false)
    expect(parseOverrideInput('Infinity')).toBe(false)
  })
})

describe('formatting', () => {
  it('formats a timecode as m:ss.t', () => {
    expect(formatTimecode(0)).toBe('0:00.0')
    expect(formatTimecode(0.9)).toBe('0:00.9')
    expect(formatTimecode(4.25)).toBe('0:04.2')
    expect(formatTimecode(61.5)).toBe('1:01.5')
    expect(formatTimecode(-1)).toBe('0:00.0')
  })

  it('formats a length as 4.2s', () => {
    expect(formatDuration(4.2)).toBe('4.2s')
    expect(formatDuration(0.6)).toBe('0.6s')
    expect(formatDuration(0)).toBe('0.0s')
  })
})
