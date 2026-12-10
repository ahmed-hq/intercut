/**
 * The shape of a project as it's saved to IndexedDB, and the pure mapping to
 * and from it. No IndexedDB here — see `src/features/persistence/db.ts` for
 * the actual storage; this module only knows how to turn a project into
 * something serializable and back.
 *
 * Nothing here ever leaves the device: a `File` is a `Blob` with a name and
 * a type, and IndexedDB stores Blobs directly (structured clone), so the
 * photo data itself is what gets persisted — no base64, no upload.
 *
 * `url` and `thumb` are object URLs and never survive a reload, so neither
 * is part of the persisted shape; the caller recreates `url` with
 * `URL.createObjectURL` and regenerates `thumb` after loading.
 */

import type { Fit, Ratio } from './ratio.ts'

export const PERSISTENCE_VERSION = 1

export interface PersistedSlide {
  readonly id: string
  readonly file: File
  readonly override?: number | undefined
}

export interface PersistedProject {
  readonly version: number
  readonly slides: readonly PersistedSlide[]
  readonly name: string
  readonly defaultDuration: number
  readonly ratio: Ratio
  readonly fit: Fit
}

/** Anything with the fields a project snapshot needs to persist. */
export interface Persistable {
  readonly slides: readonly { readonly id: string; readonly file: File; readonly override?: number | undefined }[]
  readonly name: string
  readonly defaultDuration: number
  readonly ratio: Ratio
  readonly fit: Fit
}

/** A project snapshot to the record IndexedDB stores: drops `url`/`thumb`. */
export function toPersisted(state: Persistable): PersistedProject {
  return {
    version: PERSISTENCE_VERSION,
    slides: state.slides.map((slide) => ({
      id: slide.id,
      file: slide.file,
      override: slide.override,
    })),
    name: state.name,
    defaultDuration: state.defaultDuration,
    ratio: state.ratio,
    fit: state.fit,
  }
}

/**
 * A stored record back to the fields a project needs, minus `url`/`thumb` —
 * the caller (which has `URL` and can decode images) creates those.
 */
export function fromPersisted(record: PersistedProject): {
  slides: PersistedSlide[]
  name: string
  defaultDuration: number
  ratio: Ratio
  fit: Fit
} {
  return {
    slides: record.slides.map((slide) => ({ id: slide.id, file: slide.file, override: slide.override })),
    name: record.name,
    defaultDuration: record.defaultDuration,
    ratio: record.ratio,
    fit: record.fit,
  }
}
