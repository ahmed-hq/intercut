import { AnimatePresence, m } from 'motion/react'
import './TimelineHeader.css'
import { AddButton } from '../import/AddButton.tsx'
import { DurationSlider } from './DurationSlider.tsx'
import { ZoomControl } from './ZoomControl.tsx'
import { useProject } from '../../app/store.ts'
import { formatDuration, totalDuration } from '../../lib/duration.ts'
import { durations, ease, pressTap, springs } from '../../styles/motion.ts'

export interface TimelineHeaderProps {
  pxPerSecond: number
  zoomMin: number
  zoomMax: number
  isZoomFit: boolean
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomFit: () => void
}

/** Figma: Header (10037:1205). Title and counts left, timing controls right. */
export function TimelineHeader({
  pxPerSecond,
  zoomMin,
  zoomMax,
  isZoomFit,
  onZoomIn,
  onZoomOut,
  onZoomFit,
}: TimelineHeaderProps) {
  const slides = useProject((state) => state.slides)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const clearOverrides = useProject((state) => state.clearOverrides)
  const notice = useProject((state) => state.notice)
  const customCount = slides.filter((slide) => slide.override !== undefined).length

  return (
    <header className="tl-header">
      <div className="tl-header__info">
        <h2 className="tl-header__title">Timeline</h2>
        {/* Nothing to count yet — the badge and total only mean something
            once there's a first clip. */}
        {slides.length > 0 ? (
          <>
            <span className="tl-header__count tabular">{slides.length}</span>
            <span className="tl-header__total tabular">
              {formatDuration(totalDuration(slides, defaultDuration))}
            </span>
          </>
        ) : null}
      </div>

      <div className="tl-header__timing">
        <AnimatePresence>
          {customCount > 0 ? (
            <m.div
              className="tl-custom"
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -4 }}
              transition={{ duration: durations.base, ease }}
            >
              <span className="tl-custom__dot" aria-hidden="true" />
              <span className="tl-custom__label">{customCount} custom</span>
              <m.button
                type="button"
                className="tl-custom__reset"
                onClick={clearOverrides}
                whileTap={pressTap}
                transition={springs.press}
              >
                Reset
              </m.button>
            </m.div>
          ) : null}
        </AnimatePresence>
        {notice ? <span className="tl-header__notice">{notice}</span> : null}
        <ZoomControl
          pxPerSecond={pxPerSecond}
          min={zoomMin}
          max={zoomMax}
          isFit={isZoomFit}
          onZoomIn={onZoomIn}
          onZoomOut={onZoomOut}
          onZoomFit={onZoomFit}
        />
        <DurationSlider />
        <AddButton />
      </div>
    </header>
  )
}
