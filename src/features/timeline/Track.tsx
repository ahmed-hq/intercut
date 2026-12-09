import { useRef, useState } from 'react'
import { AnimatePresence, LazyMotion } from 'motion/react'
import { Reorder } from 'motion/react-m'
import './Track.css'
import { Clip } from './Clip.tsx'
import { Playhead } from './Playhead.tsx'
import { useProject } from '../../app/store.ts'
import { totalDuration } from '../../lib/duration.ts'
import { diffReorder, newcomerOrder } from '../../lib/reorder.ts'
import { layoutClips, rulerMarks, trackWidth, trimPositions } from '../../lib/track.ts'
import { useLiveOverlay } from './useLiveOverlay.ts'
import { loadDomMax } from '../../styles/motion.ts'

/**
 * Figma: Track (10037:1222).
 *
 * A second-ruler across the top, duration-sized clips beneath it, a trim
 * handle in each gap, and the playhead with its knob over everything.
 * Dragging the handles arrives in a later issue.
 *
 * The ruler, handles and playhead render at their settled positions in
 * `data-x`; useLiveOverlay moves them onto the clips' live edges while clip
 * widths are still springing.
 */
export function Track() {
  const slides = useProject((state) => state.slides)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const selectedId = useProject((state) => state.selectedId)
  const select = useProject((state) => state.select)
  const seek = useProject((state) => state.seek)
  const remove = useProject((state) => state.remove)
  const setOverride = useProject((state) => state.setOverride)
  const reorder = useProject((state) => state.reorder)
  const innerRef = useRef<HTMLDivElement>(null)

  // Which clips just arrived, numbered within their own batch, so the
  // entrance stagger starts from zero for every import (derived state: React
  // re-renders straight away with the update, before anything commits).
  const [seen, setSeen] = useState(slides)
  const [newcomers, setNewcomers] = useState(() => newcomerOrder([], slides.map((s) => s.id)))
  if (seen !== slides) {
    setSeen(slides)
    setNewcomers(newcomerOrder(seen.map((s) => s.id), slides.map((s) => s.id)))
  }

  const boxes = layoutClips(slides, defaultDuration)
  const total = totalDuration(slides, defaultDuration)
  const { playheadRef, schedulePlace } = useLiveOverlay(
    innerRef,
    slides.map((slide) => slide.id),
    boxes,
    total,
  )

  if (slides.length === 0) return <div className="track" />

  const marks = rulerMarks(boxes, total)
  const trims = trimPositions(boxes)

  return (
    <div className="track">
      <div ref={innerRef} className="track__inner" style={{ width: `${trackWidth(boxes)}px` }}>
        {marks.map((mark) =>
          mark.label ? (
            <span
              key={mark.time}
              className="track__label tabular"
              data-first={mark.time === 0 ? '' : undefined}
              data-x={mark.x}
            >
              {mark.label}
            </span>
          ) : (
            <span key={mark.time} className="track__tick" data-x={mark.x} />
          ),
        )}

        {/*
         * The clips sit in flow inside the group (see .track__row). Reorder
         * renders `m` components, so this narrower LazyMotion scope loads
         * domMax (drag + layout) for just the reorder, lazily (loadDomMax).
         */}
        <LazyMotion features={loadDomMax} strict>
          <Reorder.Group
            as="div"
            axis="x"
            className="track__row"
            values={slides}
            onReorder={(next) => {
              const move = diffReorder(slides, next)
              if (move) reorder(move.from, move.to)
            }}
          >
            {/* An exited clip's gap closes on unmount; re-place the overlay then. */}
            <AnimatePresence onExitComplete={schedulePlace}>
              {slides.map((slide, index) => (
                <Clip
                  key={slide.id}
                  slide={slide}
                  index={index}
                  enterIndex={newcomers.get(slide.id) ?? 0}
                  box={boxes[index]!}
                  selected={slide.id === selectedId}
                  onSelect={() => {
                    select(slide.id === selectedId ? null : slide.id)
                    seek(boxes[index]!.start)
                  }}
                  onRemove={() => remove(slide.id)}
                  onSetOverride={(seconds) => setOverride(slide.id, seconds)}
                  onWidthChange={schedulePlace}
                />
              ))}
            </AnimatePresence>
          </Reorder.Group>
        </LazyMotion>

        {trims.map((x, index) => (
          <span key={index} className="track__trim" data-x={x} aria-hidden="true" />
        ))}

        <Playhead ref={playheadRef} />
      </div>
    </div>
  )
}
