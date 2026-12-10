import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { AnimatePresence, LazyMotion, m, useReducedMotion } from 'motion/react'
import './Track.css'
import { Clip } from './Clip.tsx'
import { Playhead } from './Playhead.tsx'
import { useProject, type Slide } from '../../app/store.ts'
import {
  FRAME_DURATION,
  MAX_DURATION,
  MIN_DURATION,
  formatDuration,
  formatTimecode,
  roundToFrames,
  snapToFrame,
  totalDuration,
} from '../../lib/duration.ts'
import { newcomerOrder, reorder as reorderItems, targetIndex } from '../../lib/reorder.ts'
import {
  layoutClips,
  nearestCut,
  resizeDuration,
  rulerMarks,
  trackWidth,
  trimHandlePositions,
  xToTime,
} from '../../lib/track.ts'
import { useLiveOverlay } from './useLiveOverlay.ts'
import { durations, loadDomMax, springs, staggerDelay } from '../../styles/motion.ts'

/** How many empty placeholder slots the ghost track shows before any photos arrive. */
const GHOST_SLOT_COUNT = 5

/**
 * The empty track: a soft preview of where clips will land. Laid out with
 * the same geometry as the real track (layoutClips, at the live default
 * duration), so the first import's clips settle into exactly these slots —
 * nothing shifts sideways, the ghost just fades out as the real clips fade
 * in on top of it (see Track's AnimatePresence, below).
 */
function GhostTrack() {
  const defaultDuration = useProject((state) => state.defaultDuration)
  const reducedMotion = useReducedMotion()
  const boxes = layoutClips(
    Array.from({ length: GHOST_SLOT_COUNT }, () => ({})),
    defaultDuration,
  )

  return (
    <m.div
      className="track__ghost"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0 : durations.fast }}
    >
      <div className="track__ghost-row" style={{ width: `${trackWidth(boxes)}px` }}>
        {boxes.map((box, index) => (
          <m.div
            key={index}
            className="track__ghost-slot"
            style={{ width: box.width }}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reducedMotion ? { duration: 0 } : { ...springs.gentle, delay: staggerDelay(index) }
            }
          />
        ))}
      </div>
      <p className="track__ghost-label">Your photos line up here</p>
    </m.div>
  )
}

/** How close to the track's edge, in client pixels, auto-scroll kicks in while scrubbing. */
const AUTO_SCROLL_EDGE = 32
/** How fast auto-scroll moves the track per rAF tick at the edge threshold. */
const AUTO_SCROLL_SPEED = 0.4
/** Shift+arrow step on a trim handle, in seconds; plain arrow steps one frame. */
const TRIM_KEY_STEP = 0.1

/** A trim handle drag in progress, tracked in a ref so pointermove never re-renders Track. */
interface TrimDrag {
  index: number
  slideId: string
  startX: number
  startDuration: number
}

/**
 * Figma: Track (10037:1222).
 *
 * A second-ruler across the top, duration-sized clips beneath it, a trim
 * handle in each gap (plus one on the last clip's trailing edge), and the
 * playhead with its knob over everything. The ruler and the playhead are
 * both scrubbable; the handles resize the clip before them.
 *
 * The ruler, handles and playhead render at their settled positions in
 * `data-x`; useLiveOverlay moves them onto the clips' live edges while clip
 * widths are still springing.
 */
export function Track() {
  const slides = useProject((state) => state.slides)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const selectedId = useProject((state) => state.selectedId)
  const select = useProject((state) => state.select)
  const seek = useProject((state) => state.seek)
  const remove = useProject((state) => state.remove)
  const setOverride = useProject((state) => state.setOverride)
  const setScrubbingDefault = useProject((state) => state.setScrubbingDefault)
  const reorderSlides = useProject((state) => state.reorder)
  const reducedMotion = useReducedMotion()
  const trackRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  // Clip drag-to-reorder. `clipDrag` holds the moving clip's id and where it
  // started; `previewOrder` is a local copy of `slides` that the drag
  // reorders live, so the whole row (and every spring already driving a
  // clip's width) just reflows — nothing is committed to the store until
  // the pointer is released. That also makes Escape free: drop the preview,
  // and the store was never touched.
  const [clipDrag, setClipDrag] = useState<{ id: string; fromIndex: number; pointerTrackX: number } | null>(
    null,
  )
  const [previewOrder, setPreviewOrder] = useState<Slide[] | null>(null)
  const clipAutoScrollRafRef = useRef<number | null>(null)
  const clipPointerClientXRef = useRef(0)

  // Scrubbing (ruler + playhead). Kept in a ref, not state, so pointermove —
  // which can fire well over 60 times a second — never re-renders Track;
  // only the chip label and cursor need a render, via the two state values.
  const scrubRef = useRef<{ clientX: number; shiftKey: boolean } | null>(null)
  const [scrubbing, setScrubbing] = useState(false)
  const [scrubTime, setScrubTime] = useState(0)

  // Trim-handle dragging. Same split: the drag itself lives in a ref, and
  // only the floating chip + grown visual need a render.
  const trimRef = useRef<TrimDrag | null>(null)
  const [trimDrag, setTrimDrag] = useState<{ index: number; duration: number } | null>(null)

  // Which clips just arrived, numbered within their own batch, so the
  // entrance stagger starts from zero for every import (derived state: React
  // re-renders straight away with the update, before anything commits).
  const [seen, setSeen] = useState(slides)
  const [newcomers, setNewcomers] = useState(() => newcomerOrder([], slides.map((s) => s.id)))
  if (seen !== slides) {
    setSeen(slides)
    setNewcomers(newcomerOrder(seen.map((s) => s.id), slides.map((s) => s.id)))
  }

  const boxes = layoutClips(slides, defaultDuration)
  const total = totalDuration(slides, defaultDuration)
  const { playheadRef, schedulePlace } = useLiveOverlay(
    innerRef,
    slides.map((slide) => slide.id),
    boxes,
    total,
  )

  // Kept current via an effect rather than read straight off `boxes` (which
  // moveScrub/startScrub close over once, below), so those callbacks' stable
  // identity — needed so the auto-scroll effect doesn't restart on every
  // layout tick — doesn't come at the cost of scrubbing against a stale
  // layout once clips resize.
  const boxesRef = useRef(boxes)
  const totalRef = useRef(total)
  useLayoutEffect(() => {
    boxesRef.current = boxes
    totalRef.current = total
  })

  // ---- Scrubbing (the ruler strip, the playhead line, its knob) ----

  const moveScrub = useCallback(
    (clientX: number, shiftKey: boolean) => {
      const inner = innerRef.current
      if (!inner) return
      const x = clientX - inner.getBoundingClientRect().left
      let time = snapToFrame(xToTime(boxesRef.current, x))
      if (shiftKey) time = nearestCut(boxesRef.current, totalRef.current, time)
      seek(time)
      setScrubTime(time)
    },
    [seek],
  )

  const startScrub = useCallback(
    (event: ReactPointerEvent<HTMLSpanElement | HTMLDivElement>) => {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      useProject.setState({ playing: false })
      scrubRef.current = { clientX: event.clientX, shiftKey: event.shiftKey }
      setScrubbing(true)
      moveScrub(event.clientX, event.shiftKey)
    },
    [moveScrub],
  )

  const onScrubMove = useCallback(
    (event: ReactPointerEvent<HTMLSpanElement | HTMLDivElement>) => {
      if (!scrubRef.current) return
      scrubRef.current = { clientX: event.clientX, shiftKey: event.shiftKey }
      moveScrub(event.clientX, event.shiftKey)
    },
    [moveScrub],
  )

  const endScrub = useCallback((event: ReactPointerEvent<HTMLSpanElement | HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    scrubRef.current = null
    setScrubbing(false)
  }, [])

  // While scrubbing, keep nudging the track underneath a pointer held near
  // either edge — rAF, not pointermove, so it keeps going even if the
  // pointer stops moving.
  useEffect(() => {
    if (!scrubbing) return
    let raf = requestAnimationFrame(tick)
    function tick() {
      const track = trackRef.current
      const drag = scrubRef.current
      if (track && drag) {
        const rect = track.getBoundingClientRect()
        let dx = 0
        if (drag.clientX < rect.left + AUTO_SCROLL_EDGE) {
          dx = -(rect.left + AUTO_SCROLL_EDGE - drag.clientX) * AUTO_SCROLL_SPEED
        } else if (drag.clientX > rect.right - AUTO_SCROLL_EDGE) {
          dx = (drag.clientX - (rect.right - AUTO_SCROLL_EDGE)) * AUTO_SCROLL_SPEED
        }
        if (dx !== 0) {
          track.scrollLeft += dx
          moveScrub(drag.clientX, drag.shiftKey)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    return () => cancelAnimationFrame(raf)
  }, [scrubbing, moveScrub])

  // ---- Trim handles (one per clip: the gap before the next clip, or, for
  // the last clip, its own trailing edge) ----

  const handleTrimDown = useCallback(
    (index: number, slideId: string, startDuration: number) =>
      (event: ReactPointerEvent<HTMLSpanElement>) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        trimRef.current = { index, slideId, startX: event.clientX, startDuration }
        setScrubbingDefault(true)
        setTrimDrag({ index, duration: startDuration })
      },
    [setScrubbingDefault],
  )

  const handleTrimMove = useCallback(
    (event: ReactPointerEvent<HTMLSpanElement>) => {
      const drag = trimRef.current
      if (!drag) return
      const next = resizeDuration(drag.startDuration, event.clientX - drag.startX)
      setOverride(drag.slideId, next)
      setTrimDrag({ index: drag.index, duration: next })
    },
    [setOverride],
  )

  const handleTrimUp = useCallback(
    (event: ReactPointerEvent<HTMLSpanElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      trimRef.current = null
      setScrubbingDefault(false)
      setTrimDrag(null)
    },
    [setScrubbingDefault],
  )

  const handleTrimDoubleClick = useCallback(
    (slideId: string) => () => setOverride(slideId, undefined),
    [setOverride],
  )

  const handleTrimKeyDown = useCallback(
    (slideId: string, duration: number) => (event: ReactKeyboardEvent<HTMLSpanElement>) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const step = event.shiftKey ? TRIM_KEY_STEP : FRAME_DURATION
      const sign = event.key === 'ArrowRight' ? 1 : -1
      setOverride(slideId, roundToFrames(duration + sign * step))
    },
    [setOverride],
  )

  // ---- Clip drag-to-reorder ----

  const stopClipAutoScroll = useCallback(() => {
    if (clipAutoScrollRafRef.current !== null) {
      cancelAnimationFrame(clipAutoScrollRafRef.current)
      clipAutoScrollRafRef.current = null
    }
  }, [])

  const startClipAutoScroll = useCallback(() => {
    if (clipAutoScrollRafRef.current !== null) return
    const tick = () => {
      const track = trackRef.current
      if (track) {
        const rect = track.getBoundingClientRect()
        const x = clipPointerClientXRef.current
        let dx = 0
        if (x < rect.left + AUTO_SCROLL_EDGE) dx = -(rect.left + AUTO_SCROLL_EDGE - x) * AUTO_SCROLL_SPEED
        else if (x > rect.right - AUTO_SCROLL_EDGE) dx = (x - (rect.right - AUTO_SCROLL_EDGE)) * AUTO_SCROLL_SPEED
        if (dx !== 0) track.scrollLeft += dx
      }
      clipAutoScrollRafRef.current = requestAnimationFrame(tick)
    }
    clipAutoScrollRafRef.current = requestAnimationFrame(tick)
  }, [])

  // Stop the auto-scroll loop if the component unmounts mid-drag.
  useEffect(() => stopClipAutoScroll, [stopClipAutoScroll])

  function handleClipDragStart(id: string, clientX: number) {
    const fromIndex = slides.findIndex((slide) => slide.id === id)
    const inner = innerRef.current
    if (fromIndex === -1 || !inner) return
    clipPointerClientXRef.current = clientX
    setPreviewOrder(slides.slice())
    setClipDrag({ id, fromIndex, pointerTrackX: clientX - inner.getBoundingClientRect().left })
    startClipAutoScroll()
  }

  function handleClipDragMove(id: string, clientX: number) {
    const inner = innerRef.current
    if (!inner) return
    clipPointerClientXRef.current = clientX
    const pointerTrackX = clientX - inner.getBoundingClientRect().left
    setClipDrag((prev) => (prev && prev.id === id ? { ...prev, pointerTrackX } : prev))
    setPreviewOrder((prev) => {
      if (!prev) return prev
      const currentIndex = prev.findIndex((slide) => slide.id === id)
      if (currentIndex === -1) return prev
      const previewBoxes = layoutClips(prev, defaultDuration)
      const target = targetIndex(previewBoxes, currentIndex, pointerTrackX)
      if (target === currentIndex) return prev
      return reorderItems(prev, currentIndex, target)
    })
  }

  function handleClipDragEnd(id: string) {
    if (clipDrag && clipDrag.id === id && previewOrder) {
      const finalIndex = previewOrder.findIndex((slide) => slide.id === id)
      if (finalIndex !== -1 && finalIndex !== clipDrag.fromIndex) {
        reorderSlides(clipDrag.fromIndex, finalIndex)
      }
    }
    setClipDrag(null)
    setPreviewOrder(null)
    stopClipAutoScroll()
  }

  function handleClipDragCancel(id: string) {
    setClipDrag((prev) => (prev && prev.id === id ? null : prev))
    setPreviewOrder(null)
    stopClipAutoScroll()
  }

  const marks = rulerMarks(boxes, total)
  const trimXs = trimHandlePositions(boxes)

  // While a clip is being dragged, the row reflows to the live preview
  // order; the ruler, trims and playhead above/below stay on the real
  // (settled) layout — their geometry is owned elsewhere.
  const displaySlides = previewOrder ?? slides
  const dragBoxes = layoutClips(displaySlides, defaultDuration)
  const draggedIndex = clipDrag ? displaySlides.findIndex((slide) => slide.id === clipDrag.id) : -1
  const draggedBox = draggedIndex !== -1 ? dragBoxes[draggedIndex] : undefined
  const clipDragOffsetX =
    clipDrag && draggedBox ? clipDrag.pointerTrackX - (draggedBox.x + draggedBox.width / 2) : 0

  return (
    <div ref={trackRef} className="track">
      {/*
       * Empty and filled are mutually exclusive, but both are keyed children
       * of one AnimatePresence (default mode, so exit and enter overlap):
       * the ghost slots fade out right as the real track — and each
       * newly-arrived Clip's own entrance — fades in on top of them, reading
       * as the ghosts morphing into the first clips rather than a hard swap.
       */}
      <AnimatePresence initial={false}>
        {slides.length === 0 ? (
          <GhostTrack key="ghost" />
        ) : (
          <m.div
            key="real"
            ref={innerRef}
            className="track__inner"
            style={{ width: `${trackWidth(boxes)}px` }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : durations.fast }}
          >
            {marks.map((mark) =>
              mark.label ? (
                <span
                  key={mark.time}
                  className="track__label tabular"
                  data-first={mark.time === 0 ? '' : undefined}
                  data-x={mark.x}
                >
                  {mark.label}
                </span>
              ) : (
                <span key={mark.time} className="track__tick" data-x={mark.x} />
              ),
            )}

            {/* Pointer down anywhere in the top 26px seeks there and keeps scrubbing while held. */}
            <div
              className="track__ruler"
              data-dragging={scrubbing ? '' : undefined}
              onPointerDown={startScrub}
              onPointerMove={onScrubMove}
              onPointerUp={endScrub}
              onPointerCancel={endScrub}
            />

            {/*
             * The clips sit in flow (see .track__row); each one drags itself via
             * plain pointer events (Clip.tsx) and reports back here, which owns
             * the actual reordering (handleClipDrag*, above). They still render
             * as `m` components for the width spring and entrance/exit, so this
             * narrower LazyMotion scope loads domMax lazily (loadDomMax).
             *
             * Clicking the row itself (not a clip) deselects.
             */}
            <LazyMotion features={loadDomMax} strict>
              <div
                className="track__row"
                onClick={(event) => {
                  if (event.target === event.currentTarget) select(null)
                }}
              >
                {/* An exited clip's gap closes on unmount; re-place the overlay then. */}
                <AnimatePresence onExitComplete={schedulePlace}>
                  {displaySlides.map((slide, index) => (
                    <Clip
                      key={slide.id}
                      slide={slide}
                      index={index}
                      enterIndex={newcomers.get(slide.id) ?? 0}
                      box={dragBoxes[index]!}
                      selected={slide.id === selectedId}
                      dragging={clipDrag?.id === slide.id}
                      dragOffsetX={clipDrag?.id === slide.id ? clipDragOffsetX : 0}
                      onSelect={() => {
                        select(slide.id === selectedId ? null : slide.id)
                        seek(dragBoxes[index]!.start)
                      }}
                      onRemove={() => remove(slide.id)}
                      onSetOverride={(seconds) => setOverride(slide.id, seconds)}
                      onWidthChange={schedulePlace}
                      onDragStart={(clientX) => handleClipDragStart(slide.id, clientX)}
                      onDragMove={(clientX) => handleClipDragMove(slide.id, clientX)}
                      onDragEnd={() => handleClipDragEnd(slide.id)}
                      onDragCancel={() => handleClipDragCancel(slide.id)}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </LazyMotion>

            {trimXs.map((x, index) => {
              const box = boxes[index]!
              const slide = slides[index]!
              const dragging = trimDrag?.index === index
              const duration = dragging ? trimDrag.duration : box.duration
              return (
                <span
                  key={slide.id}
                  className="track__trim"
                  data-x={x}
                  data-dragging={dragging ? '' : undefined}
                  role="slider"
                  tabIndex={0}
                  aria-label={`Slide ${index + 1} duration`}
                  aria-valuemin={MIN_DURATION}
                  aria-valuemax={MAX_DURATION}
                  aria-valuenow={duration}
                  aria-valuetext={formatDuration(duration)}
                  onPointerDown={handleTrimDown(index, slide.id, box.duration)}
                  onPointerMove={handleTrimMove}
                  onPointerUp={handleTrimUp}
                  onPointerCancel={handleTrimUp}
                  onDoubleClick={handleTrimDoubleClick(slide.id)}
                  onKeyDown={handleTrimKeyDown(slide.id, box.duration)}
                >
                  {dragging ? (
                    <span className="track__trim-chip tabular">{formatDuration(duration)}</span>
                  ) : null}
                </span>
              )
            })}

            <Playhead
              ref={playheadRef}
              scrubbing={scrubbing}
              label={formatTimecode(scrubTime)}
              onPointerDown={startScrub}
              onPointerMove={onScrubMove}
              onPointerUp={endScrub}
            />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}
