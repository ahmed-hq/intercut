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
import type { Fit, Ratio } from '../lib/ratio.ts'

/**
 * One image on the timeline.
 *
 * `file` is the File the user dropped in; it never leaves the device.
 * `url` is an object URL created for it, revoked when the slide is removed.
 * `override` is this slide's own duration in seconds, if the user set one.
 */
export interface Slide {
  readonly id: string
  readonly file: File
  readonly url: string
  readonly override?: number | undefined
}

export interface ProjectState {
  slides: Slide[]
  defaultDuration: number
  ratio: Ratio
  fit: Fit
  /** Playhead position in seconds. */
  time: number
  playing: boolean
  /** The clip the user has selected, if any. */
  selectedId: string | null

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
}

export const useProject = create<ProjectState>((set, get) => ({
  slides: [],
  defaultDuration: DEFAULT_DURATION,
  ratio: '4:3',
  fit: 'fill',
  time: 0,
  playing: false,
  selectedId: null,

  add: (files) =>
    set((state) => ({
      slides: [
        ...state.slides,
        ...files.map((file): Slide => ({ id: createId(), file, url: URL.createObjectURL(file) })),
      ],
    })),

  remove: (id) =>
    set((state) => {
      const slide = state.slides.find((s) => s.id === id)
      if (slide) URL.revokeObjectURL(slide.url)
      return {
        slides: state.slides.filter((s) => s.id !== id),
        selectedId: state.selectedId === id ? null : state.selectedId,
      }
    }),

  reorder: (from, to) => set((state) => ({ slides: reorder(state.slides, from, to) })),

  setOverride: (id, seconds) =>
    set((state) => ({
      slides: state.slides.map((slide) =>
        slide.id === id
          ? { ...slide, override: seconds === undefined ? undefined : clamp(seconds) }
          : slide,
      ),
    })),

  clearOverrides: () =>
    set((state) => ({
      slides: state.slides.map(({ override: _override, ...slide }) => slide),
    })),

  setDefault: (seconds) => set({ defaultDuration: clamp(seconds) }),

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
}))

function clamp(seconds: number): number {
  return roundToFrames(Math.min(seconds, MAX_DURATION))
}
