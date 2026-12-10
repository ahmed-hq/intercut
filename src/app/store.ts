import { create } from 'zustand'
import {
  DEFAULT_DURATION,
  MAX_DURATION,
  clipIndexAt,
  roundToFrames,
  startTimes,
  totalDuration,
} from '../lib/duration.ts'
import { createId } from '../lib/id.ts'
import { reorder } from '../lib/reorder.ts'
import { generateThumbnail } from '../lib/thumbnail.ts'
import type { Fit, Ratio } from '../lib/ratio.ts'

/**
 * One image on the timeline.
 *
 * `file` is the File the user dropped in; it never leaves the device.
 * `url` is an object URL created for it, revoked when the slide is removed.
 * `thumb` is a small downscaled object URL, filled in asynchronously after
 * the slide is added, also revoked on removal.
 * `override` is this slide's own duration in seconds, if the user set one.
 */
export interface Slide {
  readonly id: string
  readonly file: File
  readonly url: string
  readonly thumb?: string | undefined
  readonly override?: number | undefined
}

export interface ProjectState {
  slides: Slide[]
  /** The video's name, shown as "Untitled" in the top bar when empty. */
  name: string
  defaultDuration: number
  ratio: Ratio
  fit: Fit
  /** Playhead position in seconds. */
  time: number
  playing: boolean
  /** The clip the user has selected, if any. */
  selectedId: string | null
  /** A brief, self-clearing message — e.g. "2 files skipped". */
  notice: string | null
  /** Whether the "Each image" duration slider is actively being dragged. */
  scrubbingDefault: boolean

  /** Rename the video. Trimmed; an empty string means "Untitled". */
  setName: (name: string) => void
  /** Append images, in the order given. */
  add: (files: readonly File[]) => void
  /** Remove one slide and revoke its object URL. */
  remove: (id: string) => void
  /** Move a slide from one position to another. */
  reorder: (from: number, to: number) => void
  /** Set or clear (pass undefined) one slide's duration override. */
  setOverride: (id: string, seconds: number | undefined) => void
  /** Drop every override, so all slides follow the default again. */
  clearOverrides: () => void
  /** Change the global default. Never touches existing overrides. */
  setDefault: (seconds: number) => void
  setRatio: (ratio: Ratio) => void
  setFit: (fit: Fit) => void
  select: (id: string | null) => void
  /** Move the playhead, clamped to the slideshow. */
  seek: (seconds: number) => void
  /** Jump to the previous (-1) or next (+1) slide's first frame. */
  step: (direction: -1 | 1) => void
  togglePlay: () => void
  /** Move the playhead forward by this many seconds, looping past the end. */
  advance: (deltaSeconds: number) => void
  /** Show a brief message, cleared automatically after a few seconds. */
  notify: (message: string) => void
  /** Mark whether the default-duration slider is currently being dragged. */
  setScrubbingDefault: (value: boolean) => void
}

export const useProject = create<ProjectState>((set, get) => ({
  slides: [],
  name: '',
  defaultDuration: DEFAULT_DURATION,
  ratio: '4:3',
  fit: 'fill',
  time: 0,
  playing: false,
  selectedId: null,
  notice: null,
  scrubbingDefault: false,

  setName: (name) => set({ name: name.trim().slice(0, MAX_NAME_LENGTH) }),

  add: (files) => {
    const newSlides = files.map(
      (file): Slide => ({ id: createId(), file, url: URL.createObjectURL(file) }),
    )
    set((state) => ({ slides: [...state.slides, ...newSlides] }))
    for (const slide of newSlides) {
      void generateThumbnail(slide.file).then((thumb) => {
        if (thumb === undefined) return
        const stillPresent = get().slides.some((s) => s.id === slide.id)
        if (!stillPresent) {
          URL.revokeObjectURL(thumb)
          return
        }
        set((state) => ({
          slides: state.slides.map((s) => (s.id === slide.id ? { ...s, thumb } : s)),
        }))
      })
    }
  },

  remove: (id) =>
    set((state) => {
      const slide = state.slides.find((s) => s.id === id)
      if (slide) {
        URL.revokeObjectURL(slide.url)
        if (slide.thumb) URL.revokeObjectURL(slide.thumb)
      }
      const slides = state.slides.filter((s) => s.id !== id)
      return {
        slides,
        selectedId: state.selectedId === id ? null : state.selectedId,
        time: clampTime(state.time, slides, state.defaultDuration),
        playing: slides.length === 0 ? false : state.playing,
      }
    }),

  reorder: (from, to) => set((state) => ({ slides: reorder(state.slides, from, to) })),

  setOverride: (id, seconds) =>
    set((state) => {
      const slides = state.slides.map((slide) =>
        slide.id === id
          ? { ...slide, override: seconds === undefined ? undefined : clamp(seconds) }
          : slide,
      )
      return { slides, time: clampTime(state.time, slides, state.defaultDuration) }
    }),

  clearOverrides: () =>
    set((state) => {
      const slides = state.slides.map(({ override: _override, ...slide }) => slide)
      return { slides, time: clampTime(state.time, slides, state.defaultDuration) }
    }),

  setDefault: (seconds) =>
    set((state) => {
      const defaultDuration = clamp(seconds)
      return { defaultDuration, time: clampTime(state.time, state.slides, defaultDuration) }
    }),

  setRatio: (ratio) => set({ ratio }),

  setFit: (fit) => set({ fit }),

  select: (selectedId) => set({ selectedId }),

  seek: (seconds) =>
    set((state) => ({
      time: Math.min(Math.max(0, seconds), totalDuration(state.slides, state.defaultDuration)),
    })),

  step: (direction) => {
    const { slides, defaultDuration, time } = get()
    if (slides.length === 0) return
    const starts = startTimes(slides, defaultDuration)
    const current = clipIndexAt(slides, defaultDuration, time)
    const next = Math.min(Math.max(0, current + direction), slides.length - 1)
    set({ time: starts[next] ?? 0 })
  },

  togglePlay: () => set((state) => ({ playing: !state.playing })),

  advance: (deltaSeconds) => {
    const { slides, defaultDuration } = get()
    const total = totalDuration(slides, defaultDuration)
    if (slides.length === 0 || total <= 0) return
    set((state) => ({ time: (((state.time + deltaSeconds) % total) + total) % total }))
  },

  notify: (message) => {
    set({ notice: message })
    setTimeout(() => {
      if (get().notice === message) set({ notice: null })
    }, NOTICE_DURATION_MS)
  },

  setScrubbingDefault: (scrubbingDefault) => set({ scrubbingDefault }),
}))

const NOTICE_DURATION_MS = 4000
const MAX_NAME_LENGTH = 60

function clamp(seconds: number): number {
  return roundToFrames(Math.min(seconds, MAX_DURATION))
}

/** Keep the playhead inside the (possibly shrunk) slideshow after an edit. */
function clampTime(time: number, slides: readonly Slide[], defaultDuration: number): number {
  if (slides.length === 0) return 0
  return Math.min(Math.max(0, time), totalDuration(slides, defaultDuration))
}
