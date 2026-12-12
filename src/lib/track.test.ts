import { describe, expect, it } from 'vitest'
import { DEFAULT_DURATION, MAX_DURATION, MIN_DURATION, totalDuration } from './duration.ts'
import {
  CLIP_GAP,
  LABEL_INTERVAL,
  MAX_FIT_PX_PER_SECOND,
  MAX_PX_PER_SECOND,
  MIN_CLIP_WIDTH,
  MIN_PX_PER_SECOND,
  PX_PER_SECOND,
  TICK_INTERVAL,
  clampPxPerSecond,
  fitPxPerSecond,
  layoutClips,
  nearestCut,
  resizeDuration,
  rulerMarks,
  rulerStep,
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
    const boxes = layoutClips(figmaClips, DEFAULT_DURATION, PX_PER_SECOND)
    expect(boxes.map((b) => b.x)).toEqual([0, 128, 256, 504, 632, 760])
    expect(boxes.map((b) => b.width)).toEqual([120, 120, 240, 120, 120, 120])
  })

  it('sizes a clip by its duration at the given px-per-second', () => {
    const [box] = layoutClips([clip(1)], DEFAULT_DURATION, PX_PER_SECOND)
    expect(box!.width).toBe(PX_PER_SECOND)
  })

  it('scales clip width with pxPerSecond, independent of the reference value', () => {
    const [half] = layoutClips([clip(1)], DEFAULT_DURATION, PX_PER_SECOND / 2)
    const [double] = layoutClips([clip(1)], DEFAULT_DURATION, PX_PER_SECOND * 2)
    expect(half!.width).toBe(100)
    expect(double!.width).toBe(400)
  })

  it('is empty for no clips', () => {
    expect(layoutClips([], DEFAULT_DURATION, PX_PER_SECOND)).toEqual([])
    expect(trackWidth([])).toBe(0)
  })

  it('reports a track width without a trailing gap', () => {
    expect(trackWidth(layoutClips(figmaClips, DEFAULT_DURATION, PX_PER_SECOND))).toBe(880)
  })
})

describe('layoutClips with a minimum width', () => {
  it('floors a very short clip at 64px', () => {
    const [box] = layoutClips([clip(0.1)], DEFAULT_DURATION, PX_PER_SECOND) // 0.1s * 200 = 20px
    expect(box!.width).toBe(MIN_CLIP_WIDTH)
  })

  it('advances x by the floored width, so floored clips never overlap', () => {
    const boxes = layoutClips([clip(0.1), clip(0.1)], DEFAULT_DURATION, PX_PER_SECOND)
    expect(boxes[1]!.x).toBe(boxes[0]!.x + MIN_CLIP_WIDTH + CLIP_GAP)
  })

  it('leaves clips at or above the floor unaffected', () => {
    const [box] = layoutClips([clip(1)], DEFAULT_DURATION, PX_PER_SECOND)
    expect(box!.width).toBe(PX_PER_SECOND)
  })

  it('still applies the same fixed floor at a smaller zoom', () => {
    const [box] = layoutClips([clip(0.1)], DEFAULT_DURATION, 20) // 0.1s * 20 = 2px
    expect(box!.width).toBe(MIN_CLIP_WIDTH)
  })
})

describe('timeToX', () => {
  const boxes = layoutClips(figmaClips, DEFAULT_DURATION, PX_PER_SECOND)

  it('steps over each gap it has passed, so the ruler matches Figma', () => {
    // Figma: 1s label centered at 208, 2s at 416, 3s at 624.
    expect(timeToX(boxes, 0, PX_PER_SECOND)).toBe(0)
    expect(timeToX(boxes, 1, PX_PER_SECOND)).toBe(208)
    expect(timeToX(boxes, 2, PX_PER_SECOND)).toBe(416)
    expect(timeToX(boxes, 3, PX_PER_SECOND)).toBe(624)
  })

  it('places the playhead where Figma has it', () => {
    // Figma playhead sits at x=188 and the transport reads 0:00.9.
    expect(timeToX(boxes, 0.9, PX_PER_SECOND)).toBeCloseTo(188, 6)
  })

  it('puts a time landing exactly on a cut at the outgoing clip s edge', () => {
    // t=3.0 is the seam between clips 4 and 5: Figma marks 624, not 632.
    expect(timeToX(boxes, 3, PX_PER_SECOND)).toBe(624)
    expect(boxes[3]!.x + boxes[3]!.width).toBe(624)
  })

  it('round-trips with xToTime inside a clip', () => {
    for (const t of [0, 0.3, 0.6, 1.5, 2.4]) {
      expect(xToTime(boxes, timeToX(boxes, t, PX_PER_SECOND), PX_PER_SECOND)).toBeCloseTo(t, 6)
    }
  })

  it('round-trips at a different zoom level too', () => {
    // 120px/s keeps every figmaClips duration above the MIN_CLIP_WIDTH floor
    // (the shortest clip is 0.6s, and 0.6 * 120 = 72 > 64), so the pure
    // formula timeToX/xToTime use matches the actual box layout exactly.
    const zoomed = layoutClips(figmaClips, DEFAULT_DURATION, 120)
    for (const t of [0, 0.3, 0.6, 1.5, 2.4]) {
      expect(xToTime(zoomed, timeToX(zoomed, t, 120), 120)).toBeCloseTo(t, 6)
    }
  })
})

describe('rulerMarks', () => {
  const boxes = layoutClips(figmaClips, DEFAULT_DURATION, PX_PER_SECOND)
  const marks = rulerMarks(boxes, totalDuration(figmaClips, DEFAULT_DURATION), PX_PER_SECOND)

  it('labels whole seconds and leaves quarters as ticks', () => {
    expect(marks.filter((m) => m.label).map((m) => m.label)).toEqual(['0s', '1s', '2s', '3s', '4s'])
  })

  it('puts the first three ticks where Figma has them', () => {
    // Figma ticks at x = 50, 100, 158 (the third has stepped over a gap).
    expect(marks.slice(1, 4).map((m) => m.x)).toEqual([50, 100, 158])
  })
})

describe('rulerMarks adaptive spacing (INT-15)', () => {
  it('switches to half-second labels once zoomed in enough', () => {
    // rulerStep picks 0.5s once that clears MIN_LABEL_SPACING_PX (150px);
    // at 400px/s, 0.5 * 400 = 200px, so it steps down from the 1s default.
    const pxPerSecond = 400
    const boxes = layoutClips(figmaClips, DEFAULT_DURATION, pxPerSecond)
    const marks = rulerMarks(boxes, 2, pxPerSecond)
    expect(marks.filter((m) => m.label).map((m) => m.label)).toEqual(['0s', '0.5s', '1s', '1.5s', '2s'])
  })

  it('steps up to coarser labels once zoomed out enough', () => {
    const pxPerSecond = 25 // 1 * 25 = 25px (crowded), 5 * 25 = 125px (crowded), 10 * 25 = 250px (clears)
    const boxes = layoutClips(figmaClips, DEFAULT_DURATION, pxPerSecond)
    const marks = rulerMarks(boxes, 20, pxPerSecond)
    expect(marks.filter((m) => m.label).map((m) => m.label)).toEqual(['0s', '10s', '20s'])
  })

  it('never lets labels crowd closer than MIN_LABEL_SPACING_PX, across a zoom sweep', () => {
    for (const pxPerSecond of [MIN_PX_PER_SECOND, 25, 60, 150, 200, 400, 900, MAX_PX_PER_SECOND]) {
      const boxes = layoutClips(figmaClips, DEFAULT_DURATION, pxPerSecond)
      const marks = rulerMarks(boxes, 20, pxPerSecond)
      const labelXs = marks.filter((m) => m.label).map((m) => m.x)
      for (let i = 1; i < labelXs.length; i++) {
        expect(labelXs[i]! - labelXs[i - 1]!).toBeGreaterThanOrEqual(150)
      }
    }
  })
})

describe('rulerStep', () => {
  it('matches the original fixed values at the reference scale', () => {
    expect(rulerStep(PX_PER_SECOND)).toEqual({ label: LABEL_INTERVAL, tick: TICK_INTERVAL })
  })

  it('never returns a tick interval coarser than its label interval', () => {
    for (const pxPerSecond of [MIN_PX_PER_SECOND, 50, 150, 200, 500, MAX_PX_PER_SECOND]) {
      const { label, tick } = rulerStep(pxPerSecond)
      expect(tick).toBeLessThanOrEqual(label)
    }
  })
})

describe('clampPxPerSecond', () => {
  it('clamps to the manual zoom range', () => {
    expect(clampPxPerSecond(1)).toBe(MIN_PX_PER_SECOND)
    expect(clampPxPerSecond(10_000)).toBe(MAX_PX_PER_SECOND)
    expect(clampPxPerSecond(PX_PER_SECOND)).toBe(PX_PER_SECOND)
  })
})

describe('fitPxPerSecond', () => {
  it('zooms in to fill the panel when the project is narrower than it', () => {
    // A project 500px wide (at the reference scale) on a 600px panel should
    // scale up by exactly that ratio: 200 * 1.2 = 240px/s.
    expect(fitPxPerSecond(500, 600)).toBe(240)
  })

  it('leaves the reference scale alone once the project already fills the panel', () => {
    expect(fitPxPerSecond(2000, 1000)).toBe(PX_PER_SECOND)
    expect(fitPxPerSecond(1000, 1000)).toBe(PX_PER_SECOND)
  })

  it('clamps so a single short clip never balloons past MAX_FIT_PX_PER_SECOND', () => {
    // A lone 0.6s clip (120px at the reference scale) on a 1600px panel would
    // otherwise want 1600px/s.
    expect(fitPxPerSecond(120, 1600)).toBe(MAX_FIT_PX_PER_SECOND)
  })

  it('falls back to the reference scale for degenerate input', () => {
    expect(fitPxPerSecond(0, 1000)).toBe(PX_PER_SECOND)
    expect(fitPxPerSecond(500, 0)).toBe(PX_PER_SECOND)
  })
})

describe('trimPositions', () => {
  it('centers a handle in every gap between clips', () => {
    const boxes = layoutClips(figmaClips, DEFAULT_DURATION, PX_PER_SECOND)
    expect(trimPositions(boxes)).toEqual([124, 252, 500, 628, 756])
  })

  it('has no handle after the last clip', () => {
    expect(trimPositions(layoutClips([clip()], DEFAULT_DURATION, PX_PER_SECOND))).toEqual([])
    expect(CLIP_GAP).toBe(8)
  })
})

describe('trimHandlePositions', () => {
  it('adds one more handle, on the last clip s trailing edge', () => {
    const boxes = layoutClips(figmaClips, DEFAULT_DURATION, PX_PER_SECOND)
    expect(trimHandlePositions(boxes)).toEqual([...trimPositions(boxes), trackWidth(boxes)])
  })

  it('gives even a single clip a handle, on its own right edge', () => {
    const boxes = layoutClips([clip()], DEFAULT_DURATION, PX_PER_SECOND)
    expect(trimHandlePositions(boxes)).toEqual([trackWidth(boxes)])
  })
})

describe('resizeDuration', () => {
  it('follows the pointer 1:1 at the given px-per-second', () => {
    expect(resizeDuration(0.6, 200, PX_PER_SECOND)).toBeCloseTo(1.6, 10)
    expect(resizeDuration(0.6, -100, PX_PER_SECOND)).toBeCloseTo(0.1, 10)
  })

  it('follows the pointer 1:1 at a different zoom level', () => {
    // At half the reference scale, the same duration change takes half the pixels.
    expect(resizeDuration(0.6, 100, PX_PER_SECOND / 2)).toBeCloseTo(1.6, 10)
  })

  it('frame-snaps the result', () => {
    // 0.6s + 122px (0.61s) = 1.21s, which snaps to 1.2s (36 frames).
    expect(resizeDuration(0.6, 122, PX_PER_SECOND)).toBeCloseTo(1.2, 10)
  })

  it('clamps to the same range the duration chip allows', () => {
    expect(resizeDuration(0.6, -10_000, PX_PER_SECOND)).toBe(MIN_DURATION)
    expect(resizeDuration(0.6, 10_000, PX_PER_SECOND)).toBe(MAX_DURATION)
  })
})

describe('nearestCut', () => {
  const boxes = layoutClips(figmaClips, DEFAULT_DURATION, PX_PER_SECOND)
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
  const boxes = layoutClips(figmaClips, DEFAULT_DURATION, PX_PER_SECOND)
  const total = totalDuration(figmaClips, DEFAULT_DURATION)

  it('is the identity once the clips have settled', () => {
    const live = boxes.map(({ x, width }) => ({ x, width }))
    for (const mark of rulerMarks(boxes, total, PX_PER_SECOND)) {
      expect(toLiveX(boxes, live, mark.x)).toBe(mark.x)
    }
    for (const x of trimPositions(boxes)) expect(toLiveX(boxes, live, x)).toBe(x)
  })

  it('keeps a mark on its cut while a clip is still growing', () => {
    // Clip 3 (240px at rest) is only 120px wide so far; everything after it
    // is 120px further left than its resting spot.
    const live = boxes.map(({ x, width }, i) =>
      i < 2 ? { x, width } : i === 2 ? { x, width: 120 } : { x: x - 120, width },
    )
    // 2.4s is the cut after clip 3 (rest x 496 = 256 + 240).
    expect(toLiveX(boxes, live, timeToX(boxes, 2.4, PX_PER_SECOND))).toBe(256 + 120)
    // The 3s label (rest 624, Figma) is the cut after clip 4, which has its
    // full width but has been pushed 120px left.
    expect(toLiveX(boxes, live, timeToX(boxes, 3, PX_PER_SECOND))).toBe(624 - 120)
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
