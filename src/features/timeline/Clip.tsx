import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import './Clip.css'
import { Close } from '../../app/icons.tsx'
import type { Slide } from '../../app/store.ts'
import { formatDuration, parseOverrideInput } from '../../lib/duration.ts'
import type { ClipBox } from '../../lib/track.ts'

export interface ClipProps {
  slide: Slide
  index: number
  box: ClipBox
  selected: boolean
  onSelect: () => void
  onRemove: () => void
  onSetOverride: (seconds: number | undefined) => void
}

/** Figma: Track (10037:1222) clips. A thumbnail, a number badge, and an editable duration chip. */
export function Clip({ slide, index, box, selected, onSelect, onRemove, onSetOverride }: ClipProps) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } = useSortable({
    id: slide.id,
  })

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
    <div
      ref={setNodeRef}
      className="clip"
      style={{
        left: `${box.x}px`,
        width: `${box.width}px`,
        transform: CSS.Translate.toString(transform),
        transition,
      }}
    >
      {/*
       * clip__image is both the select target and the drag handle (dnd-kit's
       * setActivatorNodeRef), so its keydown merges dnd-kit's own handler
       * (Space only — see Track.tsx's KeyboardSensor config) with Enter for
       * select. The chip button and its input stop keydown/pointerdown
       * propagation so typing or a text-selection drag inside them can't
       * reach dnd-kit's activator.
       */}
      <div
        ref={setActivatorNodeRef}
        className="clip__image"
        {...attributes}
        aria-label={`Slide ${index + 1}, ${formatDuration(box.duration)}`}
        aria-pressed={selected}
        onClick={onSelect}
        {...listeners}
        onKeyDown={(event) => {
          listeners?.onKeyDown?.(event)
          if (event.key === 'Enter') {
            event.preventDefault()
            onSelect()
          }
        }}
      >
        {slide.thumb ? <img src={slide.thumb} alt="" /> : null}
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
      </div>
      <button type="button" className="clip__remove" aria-label={`Remove slide ${index + 1}`} onClick={onRemove}>
        <Close size={12} />
      </button>
    </div>
  )
}
