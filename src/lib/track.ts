/**
 * Laying out the timeline track.
 *
 * A clip's width is its duration: 200px per second, so 0.6s is 120px and
 * 1.2s is 240px. Clips are separated by an 8px gap that holds the trim
 * handle, and that gap is part of the track's geometry — the ruler, the
 * ticks and the playhead all have to step over it, or the labels drift
 * away from the cuts they mark.
 */

import { resolveDuration, roundToFrames, type HasOverride } from './duration.ts'

export const PX_PER_SECOND = 200
export const CLIP_GAP = 8
/** Clips never render narrower than this, even when their duration is tiny. */
export const MIN_CLIP_WIDTH = 64
/** Ruler labels every second, ticks every quarter second. */
export const TICK_INTERVAL = 0.25
export const LABEL_INTERVAL = 1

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
 * stay on the pure time * PX_PER_SECOND + gaps formula) drift from a floored
 * clip's true edges below 0.32s — harmless today since the ruler is a static
 * placeholder (INT-5 wires it to real time).
 */
export function layoutClips(clips: readonly HasOverride[], defaultDuration: number): ClipBox[] {
  const boxes: ClipBox[] = []
  let x = 0
  let start = 0
  for (const clip of clips) {
    const duration = resolveDuration(clip, defaultDuration)
    const width = Math.max(duration * PX_PER_SECOND, MIN_CLIP_WIDTH)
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
 * Convert a time to a track x. Seconds map at 200px/s, and every clip
 * boundary strictly before `time` adds the 8px gap, so the ruler stays
 * aligned with the clips it sits above.
 *
 * A boundary exactly at `time` does not add its gap: that instant belongs to
 * the trailing edge of the clip that just ended, not the leading edge of the
 * next one. This is what puts Figma's 3s label at 624 rather than 632.
 */
export function timeToX(boxes: readonly ClipBox[], time: number): number {
  let x = time * PX_PER_SECOND
  for (const box of boxes) {
    const end = box.start + box.duration
    if (end < time) x += CLIP_GAP
    else break
  }
  return x
}

/** The inverse: a track x back to a time. Used when scrubbing. */
export function xToTime(boxes: readonly ClipBox[], x: number): number {
  for (const box of boxes) {
    if (x < box.x + box.width) {
      return box.start + Math.max(0, x - box.x) / PX_PER_SECOND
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

/** Ruler marks across the whole track, one every quarter second. */
export function rulerMarks(boxes: readonly ClipBox[], total: number): RulerMark[] {
  const marks: RulerMark[] = []
  const steps = Math.floor(round(total / TICK_INTERVAL)) + 1
  for (let i = 0; i < steps; i++) {
    const time = round(i * TICK_INTERVAL)
    const isLabel = round(time % LABEL_INTERVAL) === 0
    marks.push({ time, x: timeToX(boxes, time), label: isLabel ? `${time}s` : null })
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
 * (200px/s, the same scale the track is laid out at), frame-snapped and
 * clamped to the same [1 frame, MAX_DURATION] range the duration chip
 * allows — roundToFrames already does both.
 */
export function resizeDuration(startDuration: number, deltaPx: number): number {
  return roundToFrames(startDuration + deltaPx / PX_PER_SECOND)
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
