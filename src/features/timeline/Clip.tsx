import { useEffect, useState } from 'react'
import {
  animate,
  m,
  useDragControls,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
} from 'motion/react'
import { Reorder } from 'motion/react-m'
import './Clip.css'
import { Close } from '../../app/icons.tsx'
import { useProject, type Slide } from '../../app/store.ts'
import { formatDuration, parseOverrideInput } from '../../lib/duration.ts'
import type { ClipBox } from '../../lib/track.ts'
import { durations, pressTap, springs, staggerDelay } from '../../styles/motion.ts'

export interface ClipProps {
  slide: Slide
  index: number
  /** Position among the clips that arrived in the same batch; drives the entrance stagger. */
  enterIndex: number
  box: ClipBox
  selected: boolean
  onSelect: () => void
  onRemove: () => void
  onSetOverride: (seconds: number | undefined) => void
  /** Called whenever the live width moves, so the track overlay can follow it. */
  onWidthChange: () => void
}

/** Figma: Track (10037:1222) clips. A thumbnail, a number badge, and an editable duration chip. */
export function Clip({
  slide,
  index,
  enterIndex,
  box,
  selected,
  onSelect,
  onRemove,
  onSetOverride,
  onWidthChange,
}: ClipProps) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const reorder = useProject((state) => state.reorder)
  const scrubbingDefault = useProject((state) => state.scrubbingDefault)
  const dragControls = useDragControls()
  const [dragging, setDragging] = useState(false)
  // Seeded at 0 rather than box.width: the effect below sees box.width as a
  // mismatched dependency on mount and animates width from 0 to box.width,
  // giving a fresh clip its grow-in for free — no second animate() call.
  const width = useMotionValue(0)
  const reducedMotion = useReducedMotion()
  // Fixed at mount: only the entrance is staggered, never a later resize.
  const [enterDelay] = useState(() => staggerDelay(enterIndex))
  useMotionValueEvent(width, 'change', onWidthChange)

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

  function startEditing() {
    setText(box.duration.toFixed(1))
    setEditing(true)
  }

  function commit() {
    const result = parseOverrideInput(text)
    if (result !== false) onSetOverride(result)
    setEditing(false)
  }

  return (
    <Reorder.Item
      as="div"
      value={slide}
      dragListener={false}
      dragControls={dragControls}
      // Reorder.Item makes itself a roving tab stop with its own arrow-key
      // handling; clip__image is the focus target here, so opt the wrapper out.
      tabIndex={undefined}
      style={{ width }}
      data-clip-id={slide.id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { delay: enterDelay, duration: durations.base } }}
      exit={{ width: 0, opacity: 0, transition: { duration: durations.base } }}
      whileDrag={{ scale: 1.03 }}
      transition={springs.snappy}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => setDragging(false)}
      className="clip"
      data-dragging={dragging ? '' : undefined}
    >
      {/*
       * clip__image is the select target and the drag handle: a pointerdown
       * here starts the Reorder.Item's drag. Arrow keys swap the clip one slot
       * immediately. The chip button and its input stop keydown/pointerdown
       * propagation so typing or a text-selection drag inside them can't
       * start a drag or a swap.
       */}
      <m.div
        role="button"
        tabIndex={0}
        className="clip__image"
        aria-label={`Slide ${index + 1}, ${formatDuration(box.duration)}`}
        aria-pressed={selected}
        onClick={onSelect}
        whileTap={pressTap}
        transition={springs.press}
        onPointerDown={(event) => dragControls.start(event)}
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
        {/* Not natively draggable: an HTML image drag would cancel the reorder gesture. */}
        {slide.thumb ? <img src={slide.thumb} alt="" draggable={false} /> : null}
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
          <button
            type="button"
            className="clip__duration tabular"
            data-custom={slide.override !== undefined ? '' : undefined}
            onClick={(event) => {
              event.stopPropagation()
              startEditing()
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            {formatDuration(box.duration)}
          </button>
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
    </Reorder.Item>
  )
}
