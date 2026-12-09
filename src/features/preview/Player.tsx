import './Player.css'
import { useProject } from '../../app/store.ts'
import { clipIndexAt } from '../../lib/duration.ts'
import { aspect } from '../../lib/ratio.ts'

/**
 * Figma: Player (10037:1161). The frame at the chosen ratio, showing
 * whichever slide the playhead is on.
 *
 * Hard cuts only, so this is just the current image — no transitions. The
 * frame-accurate playback loop belongs to the preview issue.
 */
export function Player() {
  const slides = useProject((state) => state.slides)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const ratio = useProject((state) => state.ratio)
  const fit = useProject((state) => state.fit)
  const time = useProject((state) => state.time)

  const index = clipIndexAt(slides, defaultDuration, time)
  const current = index >= 0 ? slides[index] : undefined

  return (
    <div
      className="player"
      data-has-image={current ? '' : undefined}
      style={{ aspectRatio: aspect(ratio) }}
    >
      {current ? (
        <>
          <img
            className="player__image"
            src={current.url}
            alt=""
            style={{ objectFit: fit === 'fill' ? 'cover' : 'contain' }}
          />
          <span className="player__counter tabular">
            {index + 1} / {slides.length}
          </span>
        </>
      ) : (
        <p className="player__promise">Your photos never leave your device</p>
      )}
    </div>
  )
}
