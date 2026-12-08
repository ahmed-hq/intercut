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
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: slide.id })

  function startEditing() {
    setText(formatDuration(box.duration))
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
      {...attributes}
      {...listeners}
    >
      <div
        className="clip__image"
        role="button"
        tabIndex={0}
        aria-label={`Slide ${index + 1}, ${formatDuration(box.duration)}`}
        aria-pressed={selected}
        onClick={onSelect}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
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
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit()
              else if (event.key === 'Escape') setEditing(false)
            }}
            ref={(el) => {
              el?.focus()
              el?.select()
            }}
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
