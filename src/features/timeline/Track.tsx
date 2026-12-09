import './Track.css'
import { Dropzone } from '../import/Dropzone.tsx'
import { useProject } from '../../app/store.ts'
import { formatDuration, totalDuration } from '../../lib/duration.ts'
import { layoutClips, rulerMarks, timeToX, trackWidth, trimPositions } from '../../lib/track.ts'

/**
 * Figma: Track (10037:1222).
 *
 * A second-ruler across the top, duration-sized clips beneath it, a trim
 * handle in each gap, and the playhead with its knob over everything.
 * Dragging the handles and the clips arrives in the timeline issue.
 */
export function Track() {
  const slides = useProject((state) => state.slides)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const selectedId = useProject((state) => state.selectedId)
  const select = useProject((state) => state.select)
  const seek = useProject((state) => state.seek)
  const time = useProject((state) => state.time)

  if (slides.length === 0) return <Dropzone />

  const boxes = layoutClips(slides, defaultDuration)
  const total = totalDuration(slides, defaultDuration)
  const marks = rulerMarks(boxes, total)
  const trims = trimPositions(boxes)
  const playheadX = timeToX(boxes, Math.min(time, total))

  return (
    <div className="track">
      <div className="track__inner" style={{ width: `${trackWidth(boxes)}px` }}>
        {marks.map((mark) =>
          mark.label ? (
            <span
              key={mark.time}
              className="track__label tabular"
              data-first={mark.time === 0 ? '' : undefined}
              style={{ left: `${mark.x}px` }}
            >
              {mark.label}
            </span>
          ) : (
            <span key={mark.time} className="track__tick" style={{ left: `${mark.x}px` }} />
          ),
        )}

        {slides.map((slide, index) => {
          const box = boxes[index]!
          return (
            <button
              key={slide.id}
              type="button"
              className="clip"
              aria-label={`Slide ${index + 1}, ${formatDuration(box.duration)}`}
              aria-pressed={slide.id === selectedId}
              style={{ left: `${box.x}px`, width: `${box.width}px` }}
              onClick={() => {
                select(slide.id === selectedId ? null : slide.id)
                seek(box.start)
              }}
            >
              <span className="clip__image">
                <img src={slide.url} alt="" />
                <span className="clip__index tabular">{index + 1}</span>
                <span
                  className="clip__duration tabular"
                  data-custom={slide.override !== undefined ? '' : undefined}
                >
                  {formatDuration(box.duration)}
                </span>
              </span>
            </button>
          )
        })}

        {trims.map((x, index) => (
          <span key={index} className="track__trim" style={{ left: `${x}px` }} aria-hidden="true" />
        ))}

        <span className="track__playhead" style={{ left: `${playheadX}px` }} aria-hidden="true">
          <span className="track__knob" />
        </span>
      </div>
    </div>
  )
}
