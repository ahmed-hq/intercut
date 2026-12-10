import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useProject } from './store.ts'
import { DEFAULT_DURATION } from '../lib/duration.ts'
import { createHistory } from '../lib/history.ts'
import { __resetDecodeLimitForTests } from '../lib/decodeLimit.ts'

/** A stand-in for a dropped image. No DOM needed. */
const fakeFile = (name: string) => ({ name, type: 'image/jpeg' }) as unknown as File

const initial = useProject.getState()

describe('project store', () => {
  let revokeObjectURL = vi.fn()

  beforeEach(() => {
    revokeObjectURL = vi.fn()
    // add() fires thumbnail generation without awaiting it, so a prior
    // test's in-flight decode can otherwise still occupy the shared
    // concurrency limiter's queue when the next test starts.
    __resetDecodeLimitForTests()
    vi.stubGlobal('URL', {
      createObjectURL: (file: File) => `blob:${file.name}`,
      revokeObjectURL,
    })
    const snapshot = { slides: [], name: '', defaultDuration: DEFAULT_DURATION, ratio: '9:16' as const, fit: 'fill' as const }
    useProject.setState({
      ...snapshot,
      time: 0,
      playing: false,
      selectedId: null,
      scrubbingDefault: false,
      notice: null,
      history: createHistory(snapshot),
      canUndo: false,
      canRedo: false,
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts empty, at 0.6s, 4:3, fill, paused at zero', () => {
    expect(initial.slides).toEqual([])
    expect(initial.defaultDuration).toBe(0.6)
    expect(initial.ratio).toBe('4:3')
    expect(initial.fit).toBe('fill')
    expect(initial.time).toBe(0)
    expect(initial.playing).toBe(false)
    expect(initial.selectedId).toBeNull()
  })

  it('steps the playhead to each slide s first frame', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg'), fakeFile('c.jpg')])
    useProject.getState().step(1)
    expect(useProject.getState().time).toBeCloseTo(0.6, 10)
    useProject.getState().step(1)
    expect(useProject.getState().time).toBeCloseTo(1.2, 10)
    useProject.getState().step(1)
    expect(useProject.getState().time).toBeCloseTo(1.2, 10) // holds at the last
    useProject.getState().step(-1)
    expect(useProject.getState().time).toBeCloseTo(0.6, 10)
  })

  it('clamps a seek to the slideshow', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
    useProject.getState().seek(99)
    expect(useProject.getState().time).toBeCloseTo(1.2, 10)
    useProject.getState().seek(-5)
    expect(useProject.getState().time).toBe(0)
  })

  it('deselecting happens when the selected slide is removed', () => {
    useProject.getState().add([fakeFile('a.jpg')])
    const [only] = useProject.getState().slides
    useProject.getState().select(only!.id)
    expect(useProject.getState().selectedId).toBe(only!.id)
    useProject.getState().remove(only!.id)
    expect(useProject.getState().selectedId).toBeNull()
  })

  it('adds slides in order with an object url each', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
    const { slides } = useProject.getState()
    expect(slides.map((s) => s.file.name)).toEqual(['a.jpg', 'b.jpg'])
    expect(slides.map((s) => s.url)).toEqual(['blob:a.jpg', 'blob:b.jpg'])
    expect(new Set(slides.map((s) => s.id)).size).toBe(2)
  })

  it('removes a slide but keeps its url alive while undo can still bring it back', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
    const [first] = useProject.getState().slides
    useProject.getState().remove(first!.id)
    expect(useProject.getState().slides.map((s) => s.file.name)).toEqual(['b.jpg'])
    expect(revokeObjectURL).not.toHaveBeenCalledWith('blob:a.jpg')

    useProject.getState().undo()
    expect(useProject.getState().slides.map((s) => s.file.name)).toEqual(['a.jpg', 'b.jpg'])
    expect(revokeObjectURL).not.toHaveBeenCalledWith('blob:a.jpg')
  })

  it('revokes a removed slide\'s url once it falls out of the undo history entirely', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
    const [first] = useProject.getState().slides
    useProject.getState().remove(first!.id)
    expect(revokeObjectURL).not.toHaveBeenCalledWith('blob:a.jpg')

    // restore() hydrates a freshly loaded project and resets history to just
    // that snapshot — anything only reachable in the old history (like the
    // slide just removed) is gone for good, so its url can finally be freed.
    useProject.getState().restore({
      slides: [],
      name: '',
      defaultDuration: DEFAULT_DURATION,
      ratio: '4:3',
      fit: 'fill',
    })
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:a.jpg')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:b.jpg')
  })

  it('reorders slides', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg'), fakeFile('c.jpg')])
    useProject.getState().reorder(0, 2)
    expect(useProject.getState().slides.map((s) => s.file.name)).toEqual([
      'b.jpg',
      'c.jpg',
      'a.jpg',
    ])
  })

  it('sets and clears one slide override, frame-aligned', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
    const [first] = useProject.getState().slides
    useProject.getState().setOverride(first!.id, 0.62)
    expect(useProject.getState().slides[0]!.override).toBeCloseTo(19 / 30, 10)
    expect(useProject.getState().slides[1]!.override).toBeUndefined()

    useProject.getState().setOverride(first!.id, undefined)
    expect(useProject.getState().slides[0]!.override).toBeUndefined()
  })

  it('clearOverrides drops every override', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
    const ids = useProject.getState().slides.map((s) => s.id)
    ids.forEach((id, i) => useProject.getState().setOverride(id, 1 + i))
    useProject.getState().clearOverrides()
    expect(useProject.getState().slides.every((s) => s.override === undefined)).toBe(true)
  })

  it('changing the default never touches overrides', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
    const [first] = useProject.getState().slides
    useProject.getState().setOverride(first!.id, 2)
    useProject.getState().setDefault(1.5)
    expect(useProject.getState().defaultDuration).toBe(1.5)
    expect(useProject.getState().slides[0]!.override).toBe(2)
  })

  it('advances the playhead and loops past the end', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')]) // 0.6s each, total 1.2s
    useProject.getState().advance(1.0)
    expect(useProject.getState().time).toBeCloseTo(1.0, 10)
    useProject.getState().advance(0.5) // 1.5 -> wraps past 1.2
    expect(useProject.getState().time).toBeCloseTo(0.3, 10)
  })

  it('does nothing to time when there are no slides', () => {
    useProject.getState().advance(1)
    expect(useProject.getState().time).toBe(0)
  })

  it('clamps time to the new total when the playing slide is removed, without stopping playback', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
    useProject.getState().seek(1.1)
    useProject.getState().togglePlay()
    const [, second] = useProject.getState().slides
    useProject.getState().remove(second!.id)
    expect(useProject.getState().time).toBeCloseTo(0.6, 10) // clamped to new 0.6s total
    expect(useProject.getState().playing).toBe(true) // a slide remains, so playback continues
  })

  it('stops and resets when the last slide is removed', () => {
    useProject.getState().add([fakeFile('a.jpg')])
    useProject.getState().togglePlay()
    const [only] = useProject.getState().slides
    useProject.getState().remove(only!.id)
    expect(useProject.getState().time).toBe(0)
    expect(useProject.getState().playing).toBe(false)
  })

  it('pulls time back when an override shortens the current clip', () => {
    useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
    useProject.getState().seek(1.1)
    const [first] = useProject.getState().slides
    useProject.getState().setOverride(first!.id, 0.1)
    expect(useProject.getState().time).toBeCloseTo(0.7, 10) // new total 0.1 + 0.6
  })

  it('sets ratio and fit', () => {
    useProject.getState().setRatio('16:9')
    useProject.getState().setFit('fit')
    expect(useProject.getState().ratio).toBe('16:9')
    expect(useProject.getState().fit).toBe('fit')
  })

  it('adds a slide with no thumbnail yet', () => {
    useProject.getState().add([fakeFile('a.jpg')])
    expect(useProject.getState().slides[0]!.thumb).toBeUndefined()
  })

  it('keeps a removed slide\'s thumbnail url alive too, then revokes it once unreachable', () => {
    useProject.getState().add([fakeFile('a.jpg')])
    const [slide] = useProject.getState().slides
    useProject.getState().setThumb(slide!.id, 'blob:thumb-1')
    useProject.getState().remove(slide!.id)
    expect(revokeObjectURL).not.toHaveBeenCalledWith('blob:thumb-1')

    useProject.getState().restore({
      slides: [],
      name: '',
      defaultDuration: DEFAULT_DURATION,
      ratio: '4:3',
      fit: 'fill',
    })
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:thumb-1')
  })

  it('revokes an in-flight thumbnail instead of resurrecting a slide removed before it resolved', async () => {
    let resolveBitmap!: (bitmap: { width: number; height: number; close: () => void }) => void
    vi.stubGlobal('createImageBitmap', () => new Promise((resolve) => { resolveBitmap = resolve }))
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        width: number
        height: number
        constructor(width: number, height: number) {
          this.width = width
          this.height = height
        }
        getContext() {
          return { drawImage: () => {} }
        }
        convertToBlob() {
          return Promise.resolve(new Blob())
        }
      },
    )
    vi.stubGlobal('URL', {
      createObjectURL: (input: unknown) => (input instanceof Blob ? 'blob:thumb-pending' : `blob:${(input as File).name}`),
      revokeObjectURL,
    })

    useProject.getState().add([fakeFile('a.jpg')])
    const [slide] = useProject.getState().slides
    useProject.getState().remove(slide!.id)

    resolveBitmap({ width: 100, height: 100, close: () => {} })

    await vi.waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:thumb-pending'))
    expect(useProject.getState().slides).toEqual([])
  })

  it('notify sets the notice and clears it after a delay', () => {
    vi.useFakeTimers()
    useProject.getState().notify('2 files skipped')
    expect(useProject.getState().notice).toBe('2 files skipped')
    vi.advanceTimersByTime(4000)
    expect(useProject.getState().notice).toBeNull()
    vi.useRealTimers()
  })

  it('tracks whether the default-duration slider is being scrubbed', () => {
    expect(useProject.getState().scrubbingDefault).toBe(false)
    useProject.getState().setScrubbingDefault(true)
    expect(useProject.getState().scrubbingDefault).toBe(true)
    useProject.getState().setScrubbingDefault(false)
    expect(useProject.getState().scrubbingDefault).toBe(false)
  })
})
