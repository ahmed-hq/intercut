/**
 * The duration model.
 *
 * A global default applies to every clip. A clip may carry an override, which
 * wins. Changing the default never touches overrides; Reset clears all of them.
 *
 * Export is 30 fps and a video frame is indivisible, so every duration a user
 * sees is first rounded to a whole number of frames. All arithmetic (totals,
 * playhead math, export) must go through these functions so the preview and
 * the exported file agree exactly.
 */

export const EXPORT_FPS = 30
export const FRAME_DURATION = 1 / EXPORT_FPS

/** Shortest clip we allow: one frame. */
export const MIN_DURATION = FRAME_DURATION
/** Longest clip we allow, to keep the slider meaningful. */
export const MAX_DURATION = 10

/** The default every clip starts at, in seconds. */
export const DEFAULT_DURATION = 0.6

/** Anything with an optional per-clip duration override. */
export interface HasOverride {
  readonly override?: number | undefined
}

/**
 * Round a duration to a whole number of frames at 30 fps, clamped to
 * [1 frame, MAX_DURATION]. Non-finite input falls back to one frame.
 */
export function roundToFrames(seconds: number): number {
  if (!Number.isFinite(seconds)) return MIN_DURATION
  const frames = Math.max(1, Math.round(seconds * EXPORT_FPS))
  const capped = Math.min(frames, Math.round(MAX_DURATION * EXPORT_FPS))
  return capped / EXPORT_FPS
}

/** How many whole frames a duration occupies at 30 fps. */
export function framesFor(seconds: number): number {
  return Math.round(roundToFrames(seconds) * EXPORT_FPS)
}

/**
 * Snap an arbitrary point in time — a scrub position, not a clip's own
 * duration — to the nearest whole frame. Unlike roundToFrames this never
 * clamps to MAX_DURATION: a playhead position can run well past a single
 * clip's 10s cap once there are enough clips on the track.
 */
export function snapToFrame(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0
  return Math.max(0, Math.round(seconds * EXPORT_FPS) / EXPORT_FPS)
}

/**
 * A clip's effective duration: its override if it has one, else the global
 * default. Always frame-aligned.
 */
export function resolveDuration(clip: HasOverride, defaultDuration: number): number {
  return roundToFrames(clip.override ?? defaultDuration)
}

/** Total length of the slideshow, in seconds. */
export function totalDuration(clips: readonly HasOverride[], defaultDuration: number): number {
  return clips.reduce((sum, clip) => sum + resolveDuration(clip, defaultDuration), 0)
}

/** Total length of the slideshow, in whole frames. */
export function totalFrames(clips: readonly HasOverride[], defaultDuration: number): number {
  return clips.reduce((sum, clip) => sum + framesFor(resolveDuration(clip, defaultDuration)), 0)
}

/**
 * Where each clip starts, in seconds. One entry per clip, so
 * `startTimes[i]` is the time the playhead reaches clip `i`.
 */
export function startTimes(clips: readonly HasOverride[], defaultDuration: number): number[] {
  const starts: number[] = []
  let elapsed = 0
  for (const clip of clips) {
    starts.push(elapsed)
    elapsed += resolveDuration(clip, defaultDuration)
  }
  return starts
}

/**
 * Which clip is on screen at `time` seconds. Returns -1 when there are no
 * clips; the last clip holds for times past the end.
 */
export function clipIndexAt(
  clips: readonly HasOverride[],
  defaultDuration: number,
  time: number,
): number {
  if (clips.length === 0) return -1
  let elapsed = 0
  for (let i = 0; i < clips.length; i++) {
    elapsed += resolveDuration(clips[i]!, defaultDuration)
    if (time < elapsed) return i
  }
  return clips.length - 1
}

/**
 * Parse the chip's inline-edit input. Empty or "default" (any case/whitespace)
 * means "clear the override"; a finite positive number means "set it"; anything
 * else is invalid and the caller should leave the override as it is.
 */
export function parseOverrideInput(raw: string): number | undefined | false {
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed.toLowerCase() === 'default') return undefined
  const seconds = Number(trimmed)
  if (!Number.isFinite(seconds) || seconds <= 0) return false
  return seconds
}

/** True when any clip carries an override. Drives the "custom / Reset" note. */
export function hasOverrides(clips: readonly HasOverride[]): boolean {
  return clips.some((clip) => clip.override !== undefined)
}

/** `0:00.9` — minutes, seconds, tenths. For the transport's current time. */
export function formatTimecode(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  const tenths = Math.floor(safe * 10) % 10
  const whole = Math.floor(safe)
  const mins = Math.floor(whole / 60)
  const secs = whole % 60
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`
}

/** `4.2s` — a compact length, for totals and clip labels. */
export function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  return `${safe.toFixed(1)}s`
}
