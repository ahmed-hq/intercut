/**
 * Decode-based acceptance for dropped/picked files.
 *
 * JPEG, PNG and WebP are accepted unconditionally. HEIC/HEIF are accepted
 * only if the browser can actually decode them — attempted via
 * createImageBitmap, since there's no cheaper way to know. Everything else
 * is skipped.
 */

import { limitDecode } from './decodeLimit.ts'

const ALWAYS_ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp'])
const DECODE_CHECKED = new Set(['image/heic', 'image/heif'])

export interface ClassifyResult {
  readonly accepted: File[]
  readonly skippedCount: number
}

export async function classifyFiles(files: readonly File[]): Promise<ClassifyResult> {
  const decided = await Promise.all(files.map(classifyOne))
  const accepted = decided.filter((file): file is File => file !== null)
  return { accepted, skippedCount: decided.length - accepted.length }
}

async function classifyOne(file: File): Promise<File | null> {
  if (ALWAYS_ACCEPTED.has(file.type)) return file
  if (!DECODE_CHECKED.has(file.type)) return null
  try {
    const bitmap = await limitDecode(() => createImageBitmap(file))
    bitmap.close()
    return file
  } catch {
    return null
  }
}
