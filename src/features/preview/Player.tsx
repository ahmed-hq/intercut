import { m } from 'motion/react'
import './Player.css'
import { useProject } from '../../app/store.ts'
import { BACKDROP_OVERSCALE, backdropFilter } from '../../lib/backdrop.ts'
import { clipIndexAt } from '../../lib/duration.ts'
import { aspect } from '../../lib/ratio.ts'
import { ACCEPTED_TYPES, useImport } from '../import/useImport.ts'
import { Plus } from '../../app/icons.tsx'
import { pressTap, springs } from '../../styles/motion.ts'

/** Mirrors `--stage-height` in tokens.css — the player's fixed CSS height. */
const STAGE_HEIGHT_PX = 600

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
  const { inputRef, openPicker, onInputChange } = useImport()

  const index = clipIndexAt(slides, defaultDuration, time)
  const current = index >= 0 ? slides[index] : undefined
  const shortEdge = Math.min(STAGE_HEIGHT_PX, STAGE_HEIGHT_PX * aspect(ratio))

  return (
    <m.div
      className="player"
      layout
      transition={springs.smooth}
      data-has-image={current ? '' : undefined}
      style={{ aspectRatio: aspect(ratio) }}
    >
      {slides.length === 0 ? (
        <div className="player__empty">
          <m.button
            type="button"
            className="player__empty-button"
            onClick={openPicker}
            layout="position"
            whileTap={pressTap}
            transition={{ ...springs.press, layout: springs.smooth }}
          >
            <Plus size={14} />
            <span>Drop photos to start</span>
          </m.button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_TYPES}
            multiple
            hidden
            onChange={onInputChange}
          />
        </div>
      ) : current ? (
        <>
          {/*
           * layout="position" on the children: the frame's size morph is a
           * scale transform, and these get Motion's scale correction instead of
           * stretching with it. The photo takes its new size at once and is
           * revealed by the morphing frame's clip.
           */}
          {fit === 'fit' && (
            <m.img
              className="player__backdrop"
              src={current.url}
              alt=""
              aria-hidden="true"
              layout="position"
              transition={springs.smooth}
              style={{
                filter: backdropFilter(shortEdge),
                transform: `scale(${BACKDROP_OVERSCALE})`,
              }}
            />
          )}
          <m.img
            className="player__image"
            src={current.url}
            alt=""
            layout="position"
            transition={springs.smooth}
            style={{ objectFit: fit === 'fill' ? 'cover' : 'contain' }}
          />
        </>
      ) : null}
    </m.div>
  )
}
