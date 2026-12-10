import { describe, expect, it } from 'vitest'
import { DEFAULT_DURATION, MAX_DURATION, MIN_DURATION, totalDuration } from './duration.ts'
import {
  CLIP_GAP,
  MIN_CLIP_WIDTH,
  PX_PER_SECOND,
  layoutClips,
  nearestCut,
  resizeDuration,
  rulerMarks,
  timeToX,
  toLiveX,
  trackWidth,
  trimHandlePositions,
  trimPositions,
  xToTime,
} from './track.ts'

const clip = (override?: number) => (override === undefined ? {} : { override })

/** The six clips in the Figma frame: 0.6s each, except clip 3 at 1.2s. */
const figmaClips = [clip(), clip(), clip(1.2), clip(), clip(), clip()]

describe('layoutClips', () => {
  it('matches the Figma track exactly', () => {
    const boxes = layoutClips(figmaClips, DEFAULT_DURATION)
    expect(boxes.map((b) => b.x)).toEqual([0, 128, 256, 504, 632, 760])
    expect(boxes.map((b) => b.width)).toEqual([120, 120, 240, 120, 120, 120])
  })

  it('sizes a clip by its duration at 200px per second', () => {
    const [box] = layoutClips([clip(1)], DEFAULT_DURATION)
    expect(box!.width).toBe(PX_PER_SECOND)
  })

  it('is empty for no clips', () => {
    expect(layoutClips([], DEFAULT_DURATION)).toEqual([])
    expect(trackWidth([])).toBe(0)
  })

  it('reports a track width without a trailing gap', () => {
    expect(trackWidth(layoutClips(figmaClips, DEFAULT_DURATION))).toBe(880)
  })
})

describe('layoutClips with a minimum width', () => {
  it('floors a very short clip at 64px', () => {
    const [box] = layoutClips([clip(0.1)], DEFAULT_DURATION) // 0.1s * 200 = 20px
    expect(box!.width).toBe(MIN_CLIP_WIDTH)
  })

  it('advances x by the floored width, so floored clips never overlap', () => {
    const boxes = layoutClips([clip(0.1), clip(0.1)], DEFAULT_DURATION)
    expect(boxes[1]!.x).toBe(boxes[0]!.x + MIN_CLIP_WIDTH + CLIP_GAP)
  })

  it('leaves clips at or above the floor unaffected', () => {
    const [box] = layoutClips([clip(1)], DEFAULT_DURATION)
    expect(box!.width).toBe(PX_PER_SECOND)
  })
})

describe('timeToX', () => {
  const boxes = layoutClips(figmaClips, DEFAULT_DURATION)

  it('steps over each gap it has passed, so the ruler matches Figma', () => {
    // Figma: 1s label centered at 208, 2s at 416, 3s at 624.
    expect(timeToX(boxes, 0)).toBe(0)
    expect(timeToX(boxes, 1)).toBe(208)
    expect(timeToX(boxes, 2)).toBe(416)
    expect(timeToX(boxes, 3)).toBe(624)
  })

  it('places the playhead where Figma has it', () => {
    // Figma playhead sits at x=188 and the transport reads 0:00.9.
    expect(timeToX(boxes, 0.9)).toBeCloseTo(188, 6)
  })

  it('puts a time landing exactly on a cut at the outgoing clip s edge', () => {
    // t=3.0 is the seam between clips 4 and 5: Figma marks 624, not 632.
    expect(timeToX(boxes, 3)).toBe(624)
    expect(boxes[3]!.x + boxes[3]!.width).toBe(624)
  })

  it('round-trips with xToTime inside a clip', () => {
    for (const t of [0, 0.3, 0.6, 1.5, 2.4]) {
      expect(xToTime(boxes, timeToX(boxes, t))).toBeCloseTo(t, 6)
    }
  })
})

describe('rulerMarks', () => {
  const boxes = layoutClips(figmaClips, DEFAULT_DURATION)
  const marks = rulerMarks(boxes, totalDuration(figmaClips, DEFAULT_DURATION))

  it('labels whole seconds and leaves quarters as ticks', () => {
    expect(marks.filter((m) => m.label).map((m) => m.label)).toEqual(['0s', '1s', '2s', '3s', '4s'])
  })

  it('puts the first three ticks where Figma has them', () => {
    // Figma ticks at x = 50, 100, 158 (the third has stepped over a gap).
    expect(marks.slice(1, 4).map((m) => m.x)).toEqual([50, 100, 158])
  })
})

describe('trimPositions', () => {
  it('centers a handle in every gap between clips', () => {
    const boxes = layoutClips(figmaClips, DEFAULT_DURATION)
    expect(trimPositions(boxes)).toEqual([124, 252, 500, 628, 756])
  })

  it('has no handle after the last clip', () => {
    expect(trimPositions(layoutClips([clip()], DEFAULT_DURATION))).toEqual([])
    expect(CLIP_GAP).toBe(8)
  })
})

describe('trimHandlePositions', () => {
  it('adds one more handle, on the last clip s trailing edge', () => {
    const boxes = layoutClips(figmaClips, DEFAULT_DURATION)
    expect(trimHandlePositions(boxes)).toEqual([...trimPositions(boxes), trackWidth(boxes)])
  })

  it('gives even a single clip a handle, on its own right edge', () => {
    const boxes = layoutClips([clip()], DEFAULT_DURATION)
    expect(trimHandlePositions(boxes)).toEqual([trackWidth(boxes)])
  })
})

describe('resizeDuration', () => {
  it('follows the pointer 1:1 at 200px per second', () => {
    expect(resizeDuration(0.6, 200)).toBeCloseTo(1.6, 10)
    expect(resizeDuration(0.6, -100)).toBeCloseTo(0.1, 10)
  })

  it('frame-snaps the result', () => {
    // 0.6s + 122px (0.61s) = 1.21s, which snaps to 1.2s (36 frames).
    expect(resizeDuration(0.6, 122)).toBeCloseTo(1.2, 10)
  })

  it('clamps to the same range the duration chip allows', () => {
    expect(resizeDuration(0.6, -10_000)).toBe(MIN_DURATION)
    expect(resizeDuration(0.6, 10_000)).toBe(MAX_DURATION)
  })
})

describe('nearestCut', () => {
  const boxes = layoutClips(figmaClips, DEFAULT_DURATION)
  const total = totalDuration(figmaClips, DEFAULT_DURATION)

  it('snaps to the closest clip start', () => {
    expect(nearestCut(boxes, total, 0.55)).toBeCloseTo(0.6, 10)
    expect(nearestCut(boxes, total, 0.65)).toBeCloseTo(0.6, 10)
  })

  it('snaps to the end of the track past the last clip', () => {
    expect(nearestCut(boxes, total, total - 0.01)).toBeCloseTo(total, 10)
  })

  it('snaps to zero at the very start', () => {
    expect(nearestCut(boxes, total, 0.01)).toBe(0)
  })
})

describe('toLiveX', () => {
  const boxes = layoutClips(figmaClips, DEFAULT_DURATION)
  const total = totalDuration(figmaClips, DEFAULT_DURATION)

  it('is the identity once the clips have settled', () => {
    const live = boxes.map(({ x, width }) => ({ x, width }))
    for (const mark of rulerMarks(boxes, total)) expect(toLiveX(boxes, live, mark.x)).toBe(mark.x)
    for (const x of trimPositions(boxes)) expect(toLiveX(boxes, live, x)).toBe(x)
  })

  it('keeps a mark on its cut while a clip is still growing', () => {
    // Clip 3 (240px at rest) is only 120px wide so far; everything after it
    // is 120px further left than its resting spot.
    const live = boxes.map(({ x, width }, i) =>
      i < 2 ? { x, width } : i === 2 ? { x, width: 120 } : { x: x - 120, width },
    )
    // 2.4s is the cut after clip 3 (rest x 496 = 256 + 240).
    expect(toLiveX(boxes, live, timeToX(boxes, 2.4))).toBe(256 + 120)
    // The 3s label (rest 624, Figma) is the cut after clip 4, which has its
    // full width but has been pushed 120px left.
    expect(toLiveX(boxes, live, timeToX(boxes, 3))).toBe(624 - 120)
    // Halfway through clip 3 stays halfway through its live width.
    expect(toLiveX(boxes, live, 256 + 120)).toBe(256 + 60)
    // The trim handle in the gap after clip 3 rides the live trailing edge.
    expect(toLiveX(boxes, live, trimPositions(boxes)[2]!)).toBe(256 + 120 + CLIP_GAP / 2)
  })

  it('collapses a clip’s marks to its left edge while it has no width yet', () => {
    const live = boxes.map(({ x, width }, i) => (i === 5 ? { x, width: 0 } : { x, width }))
    expect(toLiveX(boxes, live, boxes[5]!.x + 60)).toBe(boxes[5]!.x)
  })

  it('falls back to the resting box when a live box is missing', () => {
    expect(toLiveX(boxes, [], 300)).toBe(300)
  })
})
