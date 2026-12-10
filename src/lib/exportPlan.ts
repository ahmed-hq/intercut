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

/**
 * Turns a user-entered video name into a string safe to use as a file name
 * on both macOS and Windows: strips characters illegal on either platform
 * (`\ / : * ? " < > |` and control characters), collapses runs of
 * whitespace, and trims leading/trailing whitespace and the dots/spaces
 * Windows forbids at the end of a name. Spaces inside the name are kept —
 * only illegal characters are removed, so "My Trip" stays readable.
 */
export function sanitizeFileName(name: string): string {
  return name
    // eslint-disable-next-line no-control-regex -- deliberately stripping control characters
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[ .]+$/, '')
}

/**
 * The downloaded file's name: the slugified video name plus `.mp4`, or
 * `intercut-20261209-143002.mp4` when the video is unnamed (or its name
 * sanitizes to nothing, e.g. it was only illegal characters).
 */
export function exportFileName(name?: string, date: Date = new Date()): string {
  const slug = name === undefined ? '' : sanitizeFileName(name)
  if (slug) return `${slug}.mp4`

  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp =
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `intercut-${stamp}.mp4`
}
