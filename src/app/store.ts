import { create } from 'zustand'
import {
  DEFAULT_DURATION,
  MAX_DURATION,
  clipIndexAt,
  roundToFrames,
  startTimes,
  totalDuration,
} from '../lib/duration.ts'
import {
  canRedo as historyCanRedo,
  canUndo as historyCanUndo,
  createHistory,
  record as recordHistory,
  redo as redoHistory,
  undo as undoHistory,
  type History,
} from '../lib/history.ts'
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

/**
 * The subset of the project that undo/redo tracks, and the same subset
 * that gets persisted to IndexedDB (see `src/lib/persistence.ts`). `time`,
 * `playing` and `selectedId` are deliberately not part of it — scrubbing or
 * selecting a clip isn't an edit worth an undo step or a disk write.
 */
export interface ProjectSnapshot {
  slides: Slide[]
  name: string
  defaultDuration: number
  ratio: Ratio
  fit: Fit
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
  /** The undo/redo stack over `ProjectSnapshot`. */
  history: History<ProjectSnapshot>
  canUndo: boolean
  canRedo: boolean

  /** Rename the video. Trimmed; an empty string means "Untitled". */
  setName: (name: string) => void
  /** Append images, in the order given. */
  add: (files: readonly File[]) => void
  /** Remove one slide and revoke its object URL once undo can no longer bring it back. */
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
  /** Fill in one slide's thumbnail. Amends the current undo step rather than opening a new one. */
  setThumb: (id: string, thumb: string | undefined) => void
  /** Undo the last tracked change, if there is one. */
  undo: () => void
  /** Redo the last undone change, if there is one. */
  redo: () => void
  /** Clear the project back to blank. A normal, undoable edit. */
  newProject: () => void
  /**
   * Replace the project wholesale — used once, on load, to hydrate from
   * IndexedDB. Unlike every other mutator this resets the undo history
   * rather than recording a step: there's nothing before a freshly loaded
   * project to undo back to.
   */
  restore: (snapshot: ProjectSnapshot) => void
}

const initialSnapshot: ProjectSnapshot = {
  slides: [],
  name: '',
  defaultDuration: DEFAULT_DURATION,
  ratio: '4:3',
  fit: 'fill',
}

// Closure state (not part of ProjectState: it's an implementation detail of
// how a continuous gesture collapses into one undo step). `scrubbingDefault`
// already brackets both gestures that call setOverride/setDefault
// continuously — a trim-handle drag and the "Each image" slider drag — so
// it doubles as the gesture signal here: every call to setScrubbingDefault
// (starting or ending a gesture) rearms this, and the first history-affecting
// call after that opens a real step; every call after it, while still
// scrubbing, folds into that same step.
let gestureStepOpened = false

export const useProject = create<ProjectState>((set, get) => {
  /**
   * Apply a change to the fields the undo history (and persistence) track,
   * keeping `history` exactly in sync with `slides`/`name`/`defaultDuration`/
   * `ratio`/`fit`. `updater` may also return other, untracked fields (`time`,
   * `playing`, `selectedId`) which pass straight through.
   *
   * Revoking a removed slide's object URLs is handled here too, but only
   * when the step isn't coalescing: a coalesced call (a drag in progress, or
   * a thumbnail arriving) never drops a slide id from the project, only
   * changes a property on one, so the (non-trivial) reachability scan would
   * be pure overhead on what can be a per-pointermove hot path.
   */
  function withHistory(
    updater: (state: ProjectState) => Partial<ProjectState>,
    coalesce: boolean,
  ) {
    set((state) => {
      const partial = updater(state)
      const snapshot: ProjectSnapshot = {
        slides: partial.slides ?? state.slides,
        name: partial.name ?? state.name,
        defaultDuration: partial.defaultDuration ?? state.defaultDuration,
        ratio: partial.ratio ?? state.ratio,
        fit: partial.fit ?? state.fit,
      }
      const history = recordHistory(state.history, snapshot, coalesce)
      if (!coalesce) revokeUnreachable(state.history, history)
      return {
        ...partial,
        ...snapshot,
        history,
        canUndo: historyCanUndo(history),
        canRedo: historyCanRedo(history),
      }
    })
  }

  /** Whether the next setOverride/setDefault call should fold into the open step. */
  function nextCoalesce(): boolean {
    if (!get().scrubbingDefault) return false
    if (gestureStepOpened) return true
    gestureStepOpened = true
    return false
  }

  /** Kick off thumbnail generation for any currently-live slide missing one. */
  function ensureThumbnails(ids: readonly string[]) {
    for (const id of ids) {
      const slide = get().slides.find((s) => s.id === id)
      if (!slide || slide.thumb !== undefined) continue
      void generateThumbnail(slide.file).then((thumb) => {
        if (thumb === undefined) return
        const current = get().slides.find((s) => s.id === id)
        if (!current || current.thumb !== undefined) {
          URL.revokeObjectURL(thumb)
          return
        }
        get().setThumb(id, thumb)
      })
    }
  }

  return {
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
    history: createHistory(initialSnapshot),
    canUndo: false,
    canRedo: false,

    setName: (name) =>
      withHistory(() => ({ name: name.trim().slice(0, MAX_NAME_LENGTH) }), false),

    add: (files) => {
      const newSlides = files.map(
        (file): Slide => ({ id: createId(), file, url: URL.createObjectURL(file) }),
      )
      withHistory((state) => ({ slides: [...state.slides, ...newSlides] }), false)
      ensureThumbnails(newSlides.map((s) => s.id))
    },

    remove: (id) =>
      withHistory((state) => {
        const slides = state.slides.filter((s) => s.id !== id)
        return {
          slides,
          selectedId: state.selectedId === id ? null : state.selectedId,
          time: clampTime(state.time, slides, state.defaultDuration),
          playing: slides.length === 0 ? false : state.playing,
        }
      }, false),

    reorder: (from, to) =>
      withHistory((state) => ({ slides: reorder(state.slides, from, to) }), false),

    setOverride: (id, seconds) => {
      const coalesce = nextCoalesce()
      withHistory((state) => {
        const slides = state.slides.map((slide) =>
          slide.id === id
            ? { ...slide, override: seconds === undefined ? undefined : clamp(seconds) }
            : slide,
        )
        return { slides, time: clampTime(state.time, slides, state.defaultDuration) }
      }, coalesce)
    },

    clearOverrides: () =>
      withHistory((state) => {
        const slides = state.slides.map(({ override: _override, ...slide }) => slide)
        return { slides, time: clampTime(state.time, slides, state.defaultDuration) }
      }, false),

    setDefault: (seconds) => {
      const coalesce = nextCoalesce()
      withHistory((state) => {
        const defaultDuration = clamp(seconds)
        return { defaultDuration, time: clampTime(state.time, state.slides, defaultDuration) }
      }, coalesce)
    },

    setRatio: (ratio) => withHistory(() => ({ ratio }), false),

    setFit: (fit) => withHistory(() => ({ fit }), false),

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

    setScrubbingDefault: (scrubbingDefault) => {
      gestureStepOpened = false
      set({ scrubbingDefault })
    },

    setThumb: (id, thumb) =>
      withHistory(
        (state) => ({ slides: state.slides.map((s) => (s.id === id ? { ...s, thumb } : s)) }),
        true,
      ),

    undo: () => {
      const state = get()
      if (!historyCanUndo(state.history)) return
      const history = undoHistory(state.history)
      applyHistory(state.history, history)
    },

    redo: () => {
      const state = get()
      if (!historyCanRedo(state.history)) return
      const history = redoHistory(state.history)
      applyHistory(state.history, history)
    },

    newProject: () =>
      withHistory(
        () => ({
          slides: [],
          name: '',
          defaultDuration: DEFAULT_DURATION,
          ratio: '4:3',
          fit: 'fill',
          selectedId: null,
          time: 0,
          playing: false,
        }),
        false,
      ),

    restore: (snapshot) => {
      const state = get()
      const history = createHistory(snapshot)
      revokeUnreachable(state.history, history)
      set({
        ...snapshot,
        history,
        canUndo: false,
        canRedo: false,
        time: 0,
        playing: false,
        selectedId: null,
      })
      ensureThumbnails(snapshot.slides.map((s) => s.id))
    },
  }

  /** Jump `history` to a new position (undo/redo), syncing the live fields and clamping time/selection to the slides that come back. */
  function applyHistory(previous: History<ProjectSnapshot>, history: History<ProjectSnapshot>) {
    revokeUnreachable(previous, history)
    const { slides } = history.present
    set((state) => ({
      ...history.present,
      history,
      canUndo: historyCanUndo(history),
      canRedo: historyCanRedo(history),
      time: clampTime(state.time, slides, history.present.defaultDuration),
      selectedId: slides.some((s) => s.id === state.selectedId) ? state.selectedId : null,
    }))
    ensureThumbnails(slides.map((s) => s.id))
  }
})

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

/**
 * Revoke the object URLs of any slide that dropped out of `next` entirely —
 * not present in its past, present, or future anymore. A slide whose id is
 * still reachable anywhere in the stack must keep a live URL: undo/redo can
 * still bring it back on screen.
 */
function revokeUnreachable(previous: History<ProjectSnapshot>, next: History<ProjectSnapshot>): void {
  const before = reachableSlides(previous)
  const after = reachableSlides(next)
  for (const [id, slide] of before) {
    if (after.has(id)) continue
    URL.revokeObjectURL(slide.url)
    if (slide.thumb) URL.revokeObjectURL(slide.thumb)
  }
}

function reachableSlides(history: History<ProjectSnapshot>): Map<string, Slide> {
  const map = new Map<string, Slide>()
  for (const snapshot of [...history.past, history.present, ...history.future]) {
    for (const slide of snapshot.slides) map.set(slide.id, slide)
  }
  return map
}
