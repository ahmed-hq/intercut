import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  animate,
  m,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
} from 'motion/react'
import './Clip.css'
import { Close } from '../../app/icons.tsx'
import { useProject, type Slide } from '../../app/store.ts'
import { formatDuration, parseOverrideInput } from '../../lib/duration.ts'
import type { ClipBox } from '../../lib/track.ts'
import { durations, pressTap, springs, staggerDelay } from '../../styles/motion.ts'

/** Pointer movement, in CSS pixels, before a pointerdown on a clip counts as a drag rather than a click. */
const DRAG_THRESHOLD = 4

export interface ClipProps {
  slide: Slide
  index: number
  /** Position among the clips that arrived in the same batch; drives the entrance stagger. */
  enterIndex: number
  box: ClipBox
  selected: boolean
  /** Whether this is the clip currently being dragged (set by Track). */
  dragging: boolean
  /** Pixels to offset this clip by while it's the one being dragged (0 otherwise). */
  dragOffsetX: number
  onSelect: () => void
  onRemove: () => void
  onSetOverride: (seconds: number | undefined) => void
  /** Called whenever the live width moves, so the track overlay can follow it. */
  onWidthChange: () => void
  /** A drag past the movement threshold started, at this client x. */
  onDragStart: (clientX: number) => void
  /** The drag's pointer moved to this client x. */
  onDragMove: (clientX: number) => void
  /** The drag ended normally (pointer released): commit the reorder. */
  onDragEnd: () => void
  /** The drag was cancelled (Escape): discard it, order unchanged. */
  onDragCancel: () => void
}

/** Figma: Track (10037:1222) clips. A filmstrip thumbnail, a number badge, and an editable duration chip. */
export function Clip({
  slide,
  index,
  enterIndex,
  box,
  selected,
  dragging,
  dragOffsetX,
  onSelect,
  onRemove,
  onSetOverride,
  onWidthChange,
  onDragStart,
  onDragMove,
  onDragEnd,
  onDragCancel,
}: ClipProps) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const reorder = useProject((state) => state.reorder)
  const scrubbingDefault = useProject((state) => state.scrubbingDefault)
  // Seeded at 0 rather than box.width: the effect below sees box.width as a
  // mismatched dependency on mount and animates width from 0 to box.width,
  // giving a fresh clip its grow-in for free — no second animate() call.
  const width = useMotionValue(0)
  const reducedMotion = useReducedMotion()
  // Fixed at mount: only the entrance is staggered, never a later resize.
  const [enterDelay] = useState(() => staggerDelay(enterIndex))
  useMotionValueEvent(width, 'change', onWidthChange)

  // Tracks one pointer across down/move/up, entirely locally: a small
  // movement threshold tells a click from a drag, and only past it do we
  // tell Track anything. Kept in a ref, not state, so the high-frequency
  // pointermove during a drag never re-renders this component itself —
  // only Track's state (which drives dragOffsetX/dragging) does.
  const pointerRef = useRef<{ pointerId: number; x: number; y: number; started: boolean } | null>(
    null,
  )
  // Set right before a drag's pointerup fires, so the synthetic click that
  // follows a drag release doesn't also select the clip.
  const suppressClickRef = useRef(false)

  // Width springs to a new duration, except while the "Each image" slider is
  // being dragged (it must track the cursor 1:1) or under reduced motion —
  // an imperative animate() on a bare MotionValue doesn't get MotionConfig's
  // reducedMotion handling for free. A width still at 0 hasn't entered yet,
  // so it waits out the same stagger delay as the opacity fade-in.
  useEffect(() => {
    if (scrubbingDefault || reducedMotion) width.set(box.width)
    else {
      const delay = width.get() === 0 ? enterDelay : 0
      void animate(width, box.width, { ...springs.smooth, delay })
    }
  }, [box.width, scrubbingDefault, reducedMotion, width, enterDelay])

  // Escape cancels a drag, scoped to whichever clip is actually being
  // dragged (Track sets `dragging` the moment our onDragStart lands).
  useEffect(() => {
    if (!dragging) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      pointerRef.current = null
      onDragCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dragging, onDragCancel])

  function startEditing() {
    setText(box.duration.toFixed(1))
    setEditing(true)
  }

  function commit() {
    const result = parseOverrideInput(text)
    if (result !== false) onSetOverride(result)
    setEditing(false)
  }

  function handlePointerDown(event: ReactPointerEvent) {
    if (event.button !== 0) return
    pointerRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, started: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove(event: ReactPointerEvent) {
    const state = pointerRef.current
    if (!state || state.pointerId !== event.pointerId) return
    if (!state.started) {
      const dx = event.clientX - state.x
      const dy = event.clientY - state.y
      if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return
      state.started = true
      onDragStart(event.clientX)
    }
    event.preventDefault()
    onDragMove(event.clientX)
  }

  function handlePointerUp(event: ReactPointerEvent) {
    const state = pointerRef.current
    if (!state || state.pointerId !== event.pointerId) return
    pointerRef.current = null
    if (state.started) {
      suppressClickRef.current = true
      onDragEnd()
    }
  }

  function handlePointerCancel() {
    const state = pointerRef.current
    pointerRef.current = null
    if (state?.started) onDragCancel()
  }

  function handleClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    onSelect()
  }

  return (
    <m.div
      // Position-layout animation makes every *other* clip slide smoothly
      // into its new slot when a drag elsewhere reorders the row. The
      // dragged clip opts out: its position is driven directly by
      // dragOffsetX, following the pointer 1:1, not by a FLIP transition.
      layout={dragging ? false : 'position'}
      style={{ width, x: dragging ? dragOffsetX : 0 }}
      data-clip-id={slide.id}
      data-dragging={dragging ? '' : undefined}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, scale: dragging ? 1.03 : 1, transition: { delay: enterDelay, duration: durations.base } }}
      exit={{ width: 0, opacity: 0, transition: { duration: durations.base } }}
      transition={springs.snappy}
      className="clip"
    >
      {/*
       * clip__image is the select target and the drag handle: a pointerdown
       * here arms a potential drag; it only becomes one past a small
       * movement threshold, so a plain click still selects. Arrow keys swap
       * the clip one slot immediately. The chip button and its input stop
       * keydown/pointerdown propagation so typing or a text-selection drag
       * inside them can't start a drag or a swap.
       */}
      <m.div
        role="button"
        tabIndex={0}
        className="clip__image"
        aria-label={`Slide ${index + 1}, ${formatDuration(box.duration)}`}
        aria-pressed={selected}
        onClick={handleClick}
        whileTap={pressTap}
        transition={springs.press}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            onSelect()
          } else if (event.key === 'ArrowLeft') {
            event.preventDefault()
            reorder(index, index - 1)
          } else if (event.key === 'ArrowRight') {
            event.preventDefault()
            reorder(index, index + 1)
          }
        }}
      >
        {/*
         * The image tiles as a filmstrip — background-size: auto 100% scales
         * it to the clip's height and keeps its natural aspect, repeat-x
         * tiles it across the width. A clip narrower than one tile just
         * shows the (centered) middle of it, which reads as a cover crop.
         */}
        <div
          className="clip__filmstrip"
          style={slide.thumb ? { backgroundImage: `url(${slide.thumb})` } : undefined}
        />
        <span className="clip__index tabular">{index + 1}</span>
        {editing ? (
          <input
            className="clip__duration-input tabular"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
            onClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              event.stopPropagation()
              if (event.key === 'Enter') commit()
              else if (event.key === 'Escape') setEditing(false)
            }}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
          />
        ) : (
          <m.button
            type="button"
            className="clip__duration tabular"
            data-custom={slide.override !== undefined ? '' : undefined}
            onClick={(event) => {
              event.stopPropagation()
              startEditing()
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            whileTap={pressTap}
            transition={springs.press}
          >
            {formatDuration(box.duration)}
          </m.button>
        )}
      </m.div>
      <m.button
        type="button"
        className="clip__remove"
        aria-label={`Remove slide ${index + 1}`}
        onClick={onRemove}
        whileTap={pressTap}
        transition={springs.press}
      >
        <Close size={12} />
      </m.button>
    </m.div>
  )
}
