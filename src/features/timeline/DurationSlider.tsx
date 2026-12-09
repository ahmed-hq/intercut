import { Slider } from './Slider.tsx'
import { useProject } from '../../app/store.ts'
import { formatDuration } from '../../lib/duration.ts'

/**
 * The slider sets the global default only. Per-clip overrides are made on the
 * track and can go past this range; see src/lib/duration.ts.
 */
export const SLIDER_MIN = 0.1
export const SLIDER_MAX = 3
export const SLIDER_STEP = 0.1

export function DurationSlider() {
  const defaultDuration = useProject((state) => state.defaultDuration)
  const setDefault = useProject((state) => state.setDefault)
  const setScrubbingDefault = useProject((state) => state.setScrubbingDefault)
  return (
    <Slider
      label="Each image"
      value={defaultDuration}
      min={SLIDER_MIN}
      max={SLIDER_MAX}
      step={SLIDER_STEP}
      format={formatDuration}
      onChange={setDefault}
      ariaLabel="Seconds each image shows"
      onScrubChange={setScrubbingDefault}
    />
  )
}
