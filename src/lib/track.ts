/**
 * Laying out the timeline track.
 *
 * A clip's width is its duration times `pxPerSecond`, so at the Figma
 * reference scale (200px/s) 0.6s is 120px and 1.2s is 240px. Clips are
 * separated by an 8px gap that holds the trim handle, and that gap is part
 * of the track's geometry — the ruler, the ticks and the playhead all have
 * to step over it, or the labels drift away from the cuts they mark. The
 * gap stays a fixed 8px at every zoom level; only the per-second scale
 * changes (INT-15).
 */

import { resolveDuration, roundToFrames, type HasOverride } from './duration.ts'

/** The Figma reference scale: 200px per second. Zoom scales away from this. */
export const PX_PER_SECOND = 200
export const CLIP_GAP = 8
/** Clips never render narrower than this, even when their duration is tiny. */
export const MIN_CLIP_WIDTH = 64
/** Ruler labels every second, ticks every quarter second, at the reference scale. */
export const TICK_INTERVAL = 0.25
export const LABEL_INTERVAL = 1

/** Furthest a user can zoom out — needed to navigate a long, many-clip project. */
export const MIN_PX_PER_SECOND = 20
/** Furthest a user can zoom in — plenty of room to trim a single frame precisely. */
export const MAX_PX_PER_SECOND = 1600
/**
 * The zoom fit-to-width is allowed to reach. Without a cap, a one-clip
 * project on a wide panel would compute a fit scale that turns that single
 * clip into an absurdly wide block; this keeps it merely generous.
 */
export const MAX_FIT_PX_PER_SECOND = 400
/** Multiplier one zoom-in/zoom-out step (a header button or ⌘+/⌘−) applies. */
export const ZOOM_STEP = 1.25

/** Clamp a zoom level to the range a user can reach manually. */
export function clampPxPerSecond(pxPerSecond: number): number {
  return Math.min(Math.max(pxPerSecond, MIN_PX_PER_SECOND), MAX_PX_PER_SECOND)
}

/**
 * The zoom that makes a project's natural width — its width at the
 * PX_PER_SECOND reference scale — exactly fill `panelWidth`. This is the
 * "fit to width by default" behavior: a short project fills the timeline
 * instead of sitting in its left corner.
 *
 * Only zooms *in*. When the project is already at least as wide as the
 * panel, the reference scale comes back unchanged — the caller starts at
 * 200px/s and the project scrolls, same as before zoom existed. The result
 * is clamped to MAX_FIT_PX_PER_SECOND so a one-clip project doesn't balloon
 * into one implausibly wide clip.
 */
export function fitPxPerSecond(naturalWidth: number, panelWidth: number): number {
  if (naturalWidth <= 0 || panelWidth <= 0 || naturalWidth >= panelWidth) return PX_PER_SECOND
  const scale = panelWidth / naturalWidth
  return Math.min(PX_PER_SECOND * scale, MAX_FIT_PX_PER_SECOND)
}

/** Label steps the ruler can choose between, so labels never crowd at any zoom. */
const LABEL_STEPS = [0.5, 1, 5, 10] as const
/** A label must have at least this many px before the next one, or the ruler steps up. */
const MIN_LABEL_SPACING_PX = 150
/** Ticks subdivide each label interval into this many steps. */
const TICKS_PER_LABEL = 4

/**
 * The ruler's label and tick intervals (in seconds) for a given zoom. Picks
 * the finest label step from LABEL_STEPS whose on-screen spacing still
 * clears MIN_LABEL_SPACING_PX, falling back to the coarsest step once even
 * that would crowd. At the PX_PER_SECOND reference scale this resolves to
 * the original fixed values: a 1s label, a 0.25s tick.
 */
export function rulerStep(pxPerSecond: number): { label: number; tick: number } {
  const label =
    LABEL_STEPS.find((step) => step * pxPerSecond >= MIN_LABEL_SPACING_PX) ??
    LABEL_STEPS[LABEL_STEPS.length - 1]!
  return { label, tick: label / TICKS_PER_LABEL }
}

export interface ClipBox {
  /** Left edge in track pixels. */
  readonly x: number
  readonly width: number
  /** When this clip starts, in seconds. */
  readonly start: number
  readonly duration: number
}

/**
 * Place every clip along the track, gaps included.
 *
 * A clip's width is floored at MIN_CLIP_WIDTH, so timeToX/rulerMarks (which
 * stay on the pure time * pxPerSecond + gaps formula) drift from a floored
 * clip's true edges below 0.32s at the reference scale — harmless today
 * since the ruler is a static placeholder (INT-5 wires it to real time).
 */
export function layoutClips(
  clips: readonly HasOverride[],
  defaultDuration: number,
  pxPerSecond: number,
): ClipBox[] {
  const boxes: ClipBox[] = []
  let x = 0
  let start = 0
  for (const clip of clips) {
    const duration = resolveDuration(clip, defaultDuration)
    const width = Math.max(duration * pxPerSecond, MIN_CLIP_WIDTH)
    boxes.push({ x, width, start, duration })
    x += width + CLIP_GAP
    start += duration
  }
  return boxes
}

/** Total track width, gaps included. */
export function trackWidth(boxes: readonly ClipBox[]): number {
  const last = boxes[boxes.length - 1]
  return last ? last.x + last.width : 0
}

/**
 * Convert a time to a track x. Seconds map at `pxPerSecond`, and every clip
 * boundary strictly before `time` adds the 8px gap, so the ruler stays
 * aligned with the clips it sits above.
 *
 * A boundary exactly at `time` does not add its gap: that instant belongs to
 * the trailing edge of the clip that just ended, not the leading edge of the
 * next one. This is what puts Figma's 3s label at 624 rather than 632.
 */
export function timeToX(boxes: readonly ClipBox[], time: number, pxPerSecond: number): number {
  let x = time * pxPerSecond
  for (const box of boxes) {
    const end = box.start + box.duration
    if (end < time) x += CLIP_GAP
    else break
  }
  return x
}

/** The inverse: a track x back to a time. Used when scrubbing. */
export function xToTime(boxes: readonly ClipBox[], x: number, pxPerSecond: number): number {
  for (const box of boxes) {
    if (x < box.x + box.width) {
      return box.start + Math.max(0, x - box.x) / pxPerSecond
    }
  }
  const last = boxes[boxes.length - 1]
  return last ? last.start + last.duration : 0
}

export interface RulerMark {
  readonly time: number
  readonly x: number
  /** Whole seconds get a label; the quarter marks get a dot. */
  readonly label: string | null
}

/**
 * Ruler marks across the whole track. The label/tick spacing adapts to
 * `pxPerSecond` (see rulerStep) so labels never crowd, however far zoomed
 * out the project is.
 */
export function rulerMarks(
  boxes: readonly ClipBox[],
  total: number,
  pxPerSecond: number,
): RulerMark[] {
  const { label: labelInterval, tick: tickInterval } = rulerStep(pxPerSecond)
  const marks: RulerMark[] = []
  const steps = Math.floor(round(total / tickInterval)) + 1
  for (let i = 0; i < steps; i++) {
    const time = round(i * tickInterval)
    const isLabel = round(time % labelInterval) === 0
    marks.push({ time, x: timeToX(boxes, time, pxPerSecond), label: isLabel ? `${time}s` : null })
  }
  return marks
}

/** The 8px gaps between clips, where the trim handles sit. */
export function trimPositions(boxes: readonly ClipBox[]): number[] {
  return boxes.slice(0, -1).map((box) => box.x + box.width + CLIP_GAP / 2)
}

/**
 * One resize handle per clip: a gap's center resizes the clip before it, and
 * the last clip gets one more handle on its own trailing edge (the track's
 * right edge) so it can be resized too, even though it has no gap after it.
 */
export function trimHandlePositions(boxes: readonly ClipBox[]): number[] {
  return [...trimPositions(boxes), trackWidth(boxes)]
}

/**
 * The outgoing clip's new duration when its trim handle is dragged by
 * `deltaPx` track pixels from where the drag started. 1:1 with the pointer
 * at the track's current zoom, frame-snapped and clamped to the same
 * [1 frame, MAX_DURATION] range the duration chip allows — roundToFrames
 * already does both.
 */
export function resizeDuration(startDuration: number, deltaPx: number, pxPerSecond: number): number {
  return roundToFrames(startDuration + deltaPx / pxPerSecond)
}

/**
 * The cut (a clip's start time, or the end of the track) closest to `time`.
 * Used for shift-snapping a scrub to the nearest edit point.
 */
export function nearestCut(boxes: readonly ClipBox[], total: number, time: number): number {
  let best = total
  let bestDistance = Math.abs(total - time)
  for (const box of boxes) {
    const distance = Math.abs(box.start - time)
    if (distance < bestDistance) {
      best = box.start
      bestDistance = distance
    }
  }
  return best
}

/** Where a clip is actually drawn right now, which may be mid-animation. */
export interface LiveBox {
  readonly x: number
  readonly width: number
}

/**
 * Map a resting track x (from timeToX, rulerMarks or trimPositions) into the
 * live layout, while clip widths are still springing toward `boxes`.
 *
 * An x inside clip i keeps its fraction of that clip; an x in the gap after
 * it keeps its offset from the clip's trailing edge. So a mark stays on the
 * cut it labels while the clips move, and once every live box equals its
 * resting box this is the identity — the settled geometry is untouched.
 *
 * `live` is parallel to `boxes`; a missing entry falls back to the resting box.
 */
export function toLiveX(
  boxes: readonly ClipBox[],
  live: ReadonlyArray<LiveBox | undefined>,
  restX: number,
): number {
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i]!
    const now = live[i] ?? box
    const end = box.x + box.width
    if (restX <= end) {
      return now.x + (Math.max(0, restX - box.x) * now.width) / box.width
    }
    const next = boxes[i + 1]
    if (!next || restX < next.x) return now.x + now.width + (restX - end)
  }
  return restX
}

function round(n: number): number {
  return Math.round(n * 1e6) / 1e6
}
