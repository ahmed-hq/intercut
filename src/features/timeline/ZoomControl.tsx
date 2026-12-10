import './ZoomControl.css'
import { Expand, Minus, Plus } from '../../app/icons.tsx'
import { PX_PER_SECOND } from '../../lib/track.ts'

export interface ZoomControlProps {
  pxPerSecond: number
  min: number
  max: number
  /** Whether the track is currently at its fit-to-width zoom. */
  isFit: boolean
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomFit: () => void
}

/**
 * The timeline's zoom control (INT-15): − / percentage / + and a Fit
 * toggle, in the existing pill style (the same well-on-panel look as the
 * "N custom" chip next to it). The percentage reads against PX_PER_SECOND,
 * the Figma reference scale, so 100% is exactly the un-zoomed track.
 */
export function ZoomControl({ pxPerSecond, min, max, isFit, onZoomIn, onZoomOut, onZoomFit }: ZoomControlProps) {
  const percent = Math.round((pxPerSecond / PX_PER_SECOND) * 100)
  return (
    <div className="tl-zoom" role="group" aria-label="Timeline zoom">
      <button
        type="button"
        className="tl-zoom__button"
        aria-label="Zoom out"
        onClick={onZoomOut}
        disabled={pxPerSecond <= min}
      >
        <Minus size={14} />
      </button>
      <span className="tl-zoom__value tabular">{percent}%</span>
      <button
        type="button"
        className="tl-zoom__button"
        aria-label="Zoom in"
        onClick={onZoomIn}
        disabled={pxPerSecond >= max}
      >
        <Plus size={14} />
      </button>
      <button
        type="button"
        className="tl-zoom__fit"
        aria-label="Fit timeline to width"
        aria-pressed={isFit}
        data-active={isFit ? '' : undefined}
        onClick={onZoomFit}
      >
        <Expand size={14} />
      </button>
    </div>
  )
}
