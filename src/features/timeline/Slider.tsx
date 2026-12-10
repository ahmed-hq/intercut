import { useRef, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import './Slider.css'
import { durations, springs } from '../../styles/motion.ts'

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
  const [active, setActive] = useState(false)
  // The input now exits via AnimatePresence instead of unmounting in the
  // same tick, so the browser's forced blur on removal lands later, as a
  // normal blur React does deliver — which would otherwise re-run commit()
  // with stale text after Enter/Escape already resolved it. Guards that.
  const settledRef = useRef(false)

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
    settledRef.current = false
  }

  function commit() {
    if (settledRef.current) return
    settledRef.current = true
    const trimmed = text.trim()
    const parsed = Number(trimmed)
    if (trimmed !== '' && Number.isFinite(parsed)) {
      onChange(Math.min(Math.max(parsed, min), max))
    }
    setEditing(false)
  }

  function cancel() {
    settledRef.current = true
    setEditing(false)
  }

  return (
    <div
      className="slider"
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
    >
      {/*
       * The label paints first (bottom), the fill next, the thumb last: the
       * fill's opaque surface clips the label wherever it covers it, so the
       * thumb — which always rides inside the filled region — never lands
       * on top of a letter.
       */}
      <span className="slider__label">{label}</span>
      <div className="slider__fill" style={{ width: `${fill}px` }} aria-hidden="true" />
      <m.div
        className="slider__thumb"
        style={{ left: `${thumbLeft}px` }}
        aria-hidden="true"
        animate={{ scale: active ? 1.3 : 1 }}
        transition={springs.gentle}
      />
      <AnimatePresence mode="wait">
        {editing ? (
          <m.input
            key="input"
            className="slider__value-input tabular"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit()
              else if (event.key === 'Escape') cancel()
            }}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.fast }}
          />
        ) : (
          <m.button
            key="value"
            type="button"
            className="slider__value tabular"
            onClick={startEditing}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.fast }}
          >
            {format(value)}
          </m.button>
        )}
      </AnimatePresence>
      <input
        className="slider__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        onPointerDown={() => {
          setActive(true)
          onScrubChange?.(true)
        }}
        onPointerUp={() => {
          setActive(false)
          onScrubChange?.(false)
        }}
        onPointerLeave={() => onScrubChange?.(false)}
        onBlur={() => onScrubChange?.(false)}
      />
    </div>
  )
}
