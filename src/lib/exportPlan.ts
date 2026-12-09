/**
 * Turns the slide list into the ordered list of frames the encoder must
 * produce. Pure: no DOM, no WebCodecs — the encoder (src/features/export)
 * walks this plan and only then touches the browser.
 */

import { EXPORT_FPS, framesFor, resolveDuration, type HasOverride } from './duration.ts'

export interface ExportFrame {
  readonly slideIndex: number
  readonly timestamp: number
  readonly isClipStart: boolean
}

/** One entry per output frame, in order, at `fps` (default 30). */
export function planExportFrames(
  slides: readonly HasOverride[],
  defaultDuration: number,
  fps: number = EXPORT_FPS,
): ExportFrame[] {
  const frames: ExportFrame[] = []
  let globalFrame = 0
  for (let slideIndex = 0; slideIndex < slides.length; slideIndex++) {
    const count = framesFor(resolveDuration(slides[slideIndex]!, defaultDuration))
    for (let i = 0; i < count; i++) {
      frames.push({ slideIndex, timestamp: globalFrame / fps, isClipStart: i === 0 })
      globalFrame++
    }
  }
  return frames
}

/** `intercut-20261209-143002.mp4` — the downloaded file's name. */
export function exportFileName(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp =
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `intercut-${stamp}.mp4`
}
