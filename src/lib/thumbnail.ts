/**
 * A small, downscaled thumbnail for a clip.
 *
 * Clips show their image as a repeating filmstrip (CSS `background-size:
 * auto 100%` + `repeat-x` in Clip.css) rather than one stretched cover crop,
 * so the thumbnail only needs to be sharp along the clip's *height* — width
 * can be anything, it just tiles. Sizing by the long edge (as a single
 * cover-crop thumbnail would) wasted resolution on the dimension that
 * doesn't matter and starved the one that does, which is why a 3s clip used
 * to look blurry: every tile was the same under-resolved image stretched
 * wide.
 *
 * Resolves to undefined rather than throwing if decoding fails for any
 * reason.
 */

import { limitDecode } from './decodeLimit.ts'

/** The clip's image area, in CSS pixels (the 96px clip minus its 4px padding on each side). */
export const CLIP_IMAGE_HEIGHT = 88

/**
 * Clamp a devicePixelRatio to a sane decode range: below 1 makes no sense,
 * and a 1x thumbnail of a retina-scaled clip; above 3 buys no visible
 * sharpness and just decodes a bigger bitmap than the screen can show.
 */
export function clampDevicePixelRatio(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 1
  return Math.min(Math.max(ratio, 1), 3)
}

/** The target thumbnail height for a given devicePixelRatio: sharp at that scale, no sharper. */
export function thumbnailHeight(devicePixelRatio: number): number {
  return Math.round(CLIP_IMAGE_HEIGHT * clampDevicePixelRatio(devicePixelRatio))
}

function currentDevicePixelRatio(): number {
  return typeof devicePixelRatio === 'undefined' ? 1 : devicePixelRatio
}

export async function generateThumbnail(
  file: File,
  targetHeight: number = thumbnailHeight(currentDevicePixelRatio()),
): Promise<string | undefined> {
  try {
    const bitmap = await limitDecode(() => createImageBitmap(file))
    try {
      // Scale by height only, and never upscale a smaller-than-target image.
      const scale = Math.min(1, targetHeight / bitmap.height)
      const width = Math.max(1, Math.round(bitmap.width * scale))
      const height = Math.max(1, Math.round(bitmap.height * scale))
      const canvas = new OffscreenCanvas(width, height)
      const ctx = canvas.getContext('2d')
      if (!ctx) return undefined
      ctx.drawImage(bitmap, 0, 0, width, height)
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 })
      return URL.createObjectURL(blob)
    } finally {
      bitmap.close()
    }
  } catch {
    return undefined
  }
}
