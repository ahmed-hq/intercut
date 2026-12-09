import { m } from 'motion/react'
import './Transport.css'
import { Next, PauseSolid, PlaySolid, Previous } from '../../app/icons.tsx'
import { useProject } from '../../app/store.ts'
import { formatDuration, formatTimecode, totalDuration } from '../../lib/duration.ts'
import { pressTap, springs } from '../../styles/motion.ts'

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
        <m.button
          type="button"
          className="transport__button"
          aria-label="Previous slide"
          disabled={empty}
          onClick={() => step(-1)}
          whileTap={pressTap}
          transition={springs.press}
        >
          <Previous size={16} />
        </m.button>
        <m.button
          type="button"
          className="transport__button"
          aria-label="Next slide"
          disabled={empty}
          onClick={() => step(1)}
          whileTap={pressTap}
          transition={springs.press}
        >
          <Next size={16} />
        </m.button>
      </div>

      <m.button
        type="button"
        className="transport__play"
        aria-label={playing ? 'Pause' : 'Play'}
        disabled={empty}
        onClick={togglePlay}
        whileTap={pressTap}
        transition={springs.press}
      >
        {playing ? <PauseSolid size={16} /> : <PlaySolid size={16} />}
      </m.button>

      <p className="transport__time tabular">
        <span>{formatTimecode(time)}</span>
        <span className="transport__total"> / {formatDuration(total)}</span>
      </p>
    </div>
  )
}
