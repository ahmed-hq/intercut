/**
 * Crop maths for drawing an image into an output frame. Fill = cover (crop,
 * centered). Fit = contain (letterbox, centered). Canvas-agnostic: callers
 * draw `source` (image pixel space) onto `dest` (output pixel space). The
 * export encoder draws with this directly; the preview uses CSS
 * `object-fit: cover`/`contain`, which is the same formula.
 */

import type { Fit } from './ratio.ts'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

export function frameRects(image: Size, output: Size, fit: Fit): { source: Rect; dest: Rect } {
  if (fit === 'fill') {
    const { width, height } = fitAspectInside(output.width / output.height, image)
    return {
      source: centered(width, height, image),
      dest: { x: 0, y: 0, width: output.width, height: output.height },
    }
  }

  const { width, height } = fitAspectInside(image.width / image.height, output)
  return {
    source: { x: 0, y: 0, width: image.width, height: image.height },
    dest: centered(width, height, output),
  }
}

/** The largest `aspect`-shaped rect that fits inside `box`. */
function fitAspectInside(aspect: number, box: Size): { width: number; height: number } {
  const byHeight = { width: box.height * aspect, height: box.height }
  return byHeight.width <= box.width ? byHeight : { width: box.width, height: box.width / aspect }
}

/** A `width`×`height` rect centered inside `box`. */
function centered(width: number, height: number, box: Size): Rect {
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height }
}
