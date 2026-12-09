import { useState } from 'react'
import './Slider.css'

/**
 * Figma: Slider v4 (Shots) (10031:987). A filled well with the label on the
 * left and the value on the right, a thin grip riding the fill's edge, and
 * the value itself click-to-type for an exact number.
 */
const WIDTH = 240
const THUMB_WIDTH = 4
const THUMB_INSET = 6

export interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (seconds: number) => string
  onChange: (value: number) => void
  ariaLabel: string
  /** Fires on pointer down/up (and release outside the element) around a drag. */
  onScrubChange?: (scrubbing: boolean) => void
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
  ariaLabel,
  onScrubChange,
}: SliderProps) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')

  const fraction = (value - min) / (max - min)
  const fill = Math.min(Math.max(0, fraction), 1) * WIDTH
  const thumbLeft = Math.min(
    Math.max(THUMB_INSET, fill - THUMB_INSET - THUMB_WIDTH),
    WIDTH - THUMB_INSET - THUMB_WIDTH,
  )

  function startEditing() {
    // Seeded with the bare number, not format(value) — format may append a
    // unit (e.g. "0.6s"), and the typed value must round-trip through a
    // strict numeric parse below.
    setText(String(value))
    setEditing(true)
  }

  function commit() {
    const trimmed = text.trim()
    const parsed = Number(trimmed)
    if (trimmed !== '' && Number.isFinite(parsed)) {
      onChange(Math.min(Math.max(parsed, min), max))
    }
    setEditing(false)
  }

  return (
    <div className="slider">
      <div className="slider__fill" style={{ width: `${fill}px` }} aria-hidden="true" />
      <div className="slider__thumb" style={{ left: `${thumbLeft}px` }} aria-hidden="true" />
      <span className="slider__label">{label}</span>
      {editing ? (
        <input
          className="slider__value-input tabular"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            else if (event.key === 'Escape') setEditing(false)
          }}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
        />
      ) : (
        <button type="button" className="slider__value tabular" onClick={startEditing}>
          {format(value)}
        </button>
      )}
      <input
        className="slider__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        onPointerDown={() => onScrubChange?.(true)}
        onPointerUp={() => onScrubChange?.(false)}
        onPointerLeave={() => onScrubChange?.(false)}
        onBlur={() => onScrubChange?.(false)}
      />
    </div>
  )
}
