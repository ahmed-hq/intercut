import './Track.css'
import { Close } from '../../app/icons.tsx'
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
  const remove = useProject((state) => state.remove)
  const time = useProject((state) => state.time)

  if (slides.length === 0) return <div className="track" />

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
            <div
              key={slide.id}
              className="clip"
              style={{ left: `${box.x}px`, width: `${box.width}px` }}
            >
              <button
                type="button"
                className="clip__image"
                aria-label={`Slide ${index + 1}, ${formatDuration(box.duration)}`}
                aria-pressed={slide.id === selectedId}
                onClick={() => select(slide.id === selectedId ? null : slide.id)}
              >
                {slide.thumb ? <img src={slide.thumb} alt="" /> : null}
                <span className="clip__index tabular">{index + 1}</span>
                <span
                  className="clip__duration tabular"
                  data-custom={slide.override !== undefined ? '' : undefined}
                >
                  {formatDuration(box.duration)}
                </span>
              </button>
              <button
                type="button"
                className="clip__remove"
                aria-label={`Remove slide ${index + 1}`}
                onClick={() => remove(slide.id)}
              >
                <Close size={12} />
              </button>
            </div>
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
