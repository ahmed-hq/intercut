/**
 * A small, downscaled thumbnail for a clip, so the track never has to decode
 * a full-res photo just to show an 80px tile. Resolves to undefined rather
 * than throwing if decoding fails for any reason.
 */

import { limitDecode } from './decodeLimit.ts'

export const THUMB_MAX_EDGE = 160

export async function generateThumbnail(file: File): Promise<string | undefined> {
  try {
    const bitmap = await limitDecode(() => createImageBitmap(file))
    try {
      const scale = Math.min(1, THUMB_MAX_EDGE / Math.max(bitmap.width, bitmap.height))
      const width = Math.round(bitmap.width * scale)
      const height = Math.round(bitmap.height * scale)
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
