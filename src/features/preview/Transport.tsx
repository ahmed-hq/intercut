import './Transport.css'
import { Next, PauseSolid, PlaySolid, Previous } from '../../app/icons.tsx'
import { useProject } from '../../app/store.ts'
import { formatDuration, formatTimecode, totalDuration } from '../../lib/duration.ts'

/**
 * Figma: Transport (10037:1189). A prev/next pair in one pill, the play
 * button in its own wider pill, then the timecode.
 */
export function Transport() {
  const slides = useProject((state) => state.slides)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const playing = useProject((state) => state.playing)
  const time = useProject((state) => state.time)
  const togglePlay = useProject((state) => state.togglePlay)
  const step = useProject((state) => state.step)

  const total = totalDuration(slides, defaultDuration)
  const empty = slides.length === 0

  return (
    <div className="transport">
      <div className="transport__step">
        <button
          type="button"
          className="transport__button"
          aria-label="Previous slide"
          disabled={empty}
          onClick={() => step(-1)}
        >
          <Previous size={16} />
        </button>
        <button
          type="button"
          className="transport__button"
          aria-label="Next slide"
          disabled={empty}
          onClick={() => step(1)}
        >
          <Next size={16} />
        </button>
      </div>

      <button
        type="button"
        className="transport__play"
        aria-label={playing ? 'Pause' : 'Play'}
        disabled={empty}
        onClick={togglePlay}
      >
        {playing ? <PauseSolid size={16} /> : <PlaySolid size={16} />}
      </button>

      <p className="transport__time tabular">
        <span>{formatTimecode(time)}</span>
        <span className="transport__total"> / {formatDuration(total)}</span>
      </p>
    </div>
  )
}
