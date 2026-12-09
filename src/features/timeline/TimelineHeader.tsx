import './TimelineHeader.css'
import { AddButton } from '../import/AddButton.tsx'
import { DurationSlider } from './DurationSlider.tsx'
import { useProject } from '../../app/store.ts'
import { formatDuration, totalDuration } from '../../lib/duration.ts'

/** Figma: Header (10037:1205). Title and counts left, timing controls right. */
export function TimelineHeader() {
  const slides = useProject((state) => state.slides)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const clearOverrides = useProject((state) => state.clearOverrides)
  const notice = useProject((state) => state.notice)
  const customCount = slides.filter((slide) => slide.override !== undefined).length

  return (
    <header className="tl-header">
      <div className="tl-header__info">
        <h2 className="tl-header__title">Timeline</h2>
        <span className="tl-header__count tabular">{slides.length}</span>
        <span className="tl-header__total tabular">
          {formatDuration(totalDuration(slides, defaultDuration))}
        </span>
      </div>

      <div className="tl-header__timing">
        {customCount > 0 ? (
          <div className="tl-custom">
            <span className="tl-custom__dot" aria-hidden="true" />
            <span className="tl-custom__label">{customCount} custom</span>
            <button type="button" className="tl-custom__reset" onClick={clearOverrides}>
              Reset
            </button>
          </div>
        ) : null}
        {notice ? <span className="tl-header__notice">{notice}</span> : null}
        <DurationSlider />
        <AddButton />
      </div>
    </header>
  )
}
