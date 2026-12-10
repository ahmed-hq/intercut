import { describe, expect, it } from 'vitest'
import { DEFAULT_DURATION } from './duration.ts'
import { exportFileName, planExportFrames, sanitizeFileName } from './exportPlan.ts'

const clip = (override?: number) => (override === undefined ? {} : { override })

describe('planExportFrames', () => {
  it('is empty for no slides', () => {
    expect(planExportFrames([], DEFAULT_DURATION)).toEqual([])
  })

  it('gives one frame per 30fps frame at the default duration', () => {
    // 0.6s default -> 18 frames
    const frames = planExportFrames([clip()], DEFAULT_DURATION)
    expect(frames).toHaveLength(18)
    expect(frames[0]).toEqual({ slideIndex: 0, timestamp: 0, isClipStart: true })
    expect(frames[1]).toEqual({ slideIndex: 0, timestamp: 1 / 30, isClipStart: false })
    expect(frames.every((f) => f.slideIndex === 0)).toBe(true)
  })

  it('marks only the first frame of each clip as a clip start, respecting an override', () => {
    // clip 0: default (0.6s = 18 frames), clip 1: override 1s = 30 frames
    const frames = planExportFrames([clip(), clip(1)], DEFAULT_DURATION)
    expect(frames).toHaveLength(48)
    expect(frames.filter((f) => f.isClipStart).map((f) => f.slideIndex)).toEqual([0, 1])
    expect(frames[18]).toEqual({ slideIndex: 1, timestamp: 18 / 30, isClipStart: true })
    expect(frames[47]!.slideIndex).toBe(1)
  })
})

describe('sanitizeFileName', () => {
  it('keeps ordinary names, spaces included, untouched', () => {
    expect(sanitizeFileName('My Summer Trip')).toBe('My Summer Trip')
  })

  it('strips characters illegal on macOS and Windows', () => {
    expect(sanitizeFileName('Who: "Wins"? <Final> / Cut\\Best*Take|v1')).toBe(
      'Who Wins Final Cut Best Take v1',
    )
  })

  it('strips control characters', () => {
    expect(sanitizeFileName('Trip\u0007Log')).toBe('TripLog')
  })

  it('collapses runs of whitespace', () => {
    expect(sanitizeFileName('too   many    spaces')).toBe('too many spaces')
  })

  it('trims leading and trailing whitespace', () => {
    expect(sanitizeFileName('  Padded Name  ')).toBe('Padded Name')
  })

  it('trims trailing dots and spaces, which Windows forbids', () => {
    expect(sanitizeFileName('Draft...')).toBe('Draft')
    expect(sanitizeFileName('Draft. ')).toBe('Draft')
  })

  it('reduces to empty when only illegal characters were given', () => {
    expect(sanitizeFileName('???')).toBe('')
  })
})

describe('exportFileName', () => {
  it('formats as intercut-<timestamp>.mp4 when unnamed', () => {
    expect(exportFileName(undefined, new Date(2026, 11, 9, 14, 30, 2))).toBe(
      'intercut-20261209-143002.mp4',
    )
  })

  it('formats as intercut-<timestamp>.mp4 when the name is empty or whitespace', () => {
    expect(exportFileName('   ', new Date(2026, 11, 9, 14, 30, 2))).toBe(
      'intercut-20261209-143002.mp4',
    )
  })

  it('falls back to the timestamp when the name sanitizes to nothing', () => {
    expect(exportFileName('???', new Date(2026, 11, 9, 14, 30, 2))).toBe(
      'intercut-20261209-143002.mp4',
    )
  })

  it('uses the sanitized name when given one', () => {
    expect(exportFileName('My Summer Trip')).toBe('My Summer Trip.mp4')
  })
})
