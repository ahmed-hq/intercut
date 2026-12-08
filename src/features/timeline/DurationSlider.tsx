import './DurationSlider.css'
import { useProject } from '../../app/store.ts'
import { FRAME_DURATION, formatDuration } from '../../lib/duration.ts'

/**
 * Figma: Slider v4 (Shots) (10031:987). A filled well with the label on the
 * left and the value on the right, and a thin grip riding the fill's edge.
 *
 * The slider sets the global default only. Per-clip overrides are made on the
 * track and can go past this range; see src/lib/duration.ts.
 */
export const SLIDER_MIN = 0.1
export const SLIDER_MAX = 1.2

const WIDTH = 240
const THUMB_WIDTH = 4
const THUMB_INSET = 6

export function DurationSlider() {
  const defaultDuration = useProject((state) => state.defaultDuration)
  const setDefault = useProject((state) => state.setDefault)

  const fraction = (defaultDuration - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)
  const fill = Math.min(Math.max(0, fraction), 1) * WIDTH
  const thumbLeft = Math.min(
    Math.max(THUMB_INSET, fill - THUMB_INSET - THUMB_WIDTH),
    WIDTH - THUMB_INSET - THUMB_WIDTH,
  )

  return (
    <div className="slider">
      <div className="slider__fill" style={{ width: `${fill}px` }} aria-hidden="true" />
      <div className="slider__thumb" style={{ left: `${thumbLeft}px` }} aria-hidden="true" />
      <span className="slider__label">Each image</span>
      <span className="slider__value tabular">{formatDuration(defaultDuration)}</span>
      <input
        className="slider__input"
        type="range"
        min={SLIDER_MIN}
        max={SLIDER_MAX}
        step={FRAME_DURATION}
        value={defaultDuration}
        aria-label="Seconds each image shows"
        onChange={(event) => setDefault(event.target.valueAsNumber)}
      />
    </div>
  )
}
