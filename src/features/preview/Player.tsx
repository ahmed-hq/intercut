import { useRef, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import './Player.css'
import { useProject } from '../../app/store.ts'
import { BACKDROP_OVERSCALE, backdropFilter } from '../../lib/backdrop.ts'
import { clipIndexAt } from '../../lib/duration.ts'
import { aspect } from '../../lib/ratio.ts'
import { ACCEPTED_TYPES, useImport } from '../import/useImport.ts'
import { Plus } from '../../app/icons.tsx'
import { durations, pressTap, springs } from '../../styles/motion.ts'

/** A drag carrying files, as opposed to text or a link. Mirrors useGlobalDrop's check. */
function hasFiles(event: React.DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}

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
  const [dragActive, setDragActive] = useState(false)
  const dragDepthRef = useRef(0)

  const index = clipIndexAt(slides, defaultDuration, time)
  const current = index >= 0 ? slides[index] : undefined
  const shortEdge = Math.min(STAGE_HEIGHT_PX, STAGE_HEIGHT_PX * aspect(ratio))

  // Visual reaction only: the actual import on drop is handled by
  // useGlobalDrop's window-level listener (the event still bubbles there),
  // so dropping anywhere over the player already works today. This just
  // tracks whether a file drag is specifically over the player's own frame,
  // the same enter/leave-depth trick useGlobalDrop uses so a drag crossing
  // child elements doesn't flicker the state.
  function onDragEnter(event: React.DragEvent) {
    if (!hasFiles(event)) return
    event.preventDefault()
    dragDepthRef.current += 1
    setDragActive(true)
  }

  function onDragOver(event: React.DragEvent) {
    if (!hasFiles(event)) return
    event.preventDefault()
  }

  function onDragLeave(event: React.DragEvent) {
    if (!hasFiles(event)) return
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setDragActive(false)
  }

  function onDrop() {
    dragDepthRef.current = 0
    setDragActive(false)
  }

  return (
    <m.div
      className="player"
      layout
      transition={springs.smooth}
      data-has-image={current ? '' : undefined}
      style={{ aspectRatio: aspect(ratio) }}
    >
      <AnimatePresence initial={false}>
        {slides.length === 0 ? (
          <m.div
            key="empty"
            className="player__empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.base }}
          >
            {/*
             * The whole frame is one click/drop target: a full-size button,
             * clipped to the player's own rounded corners by its overflow.
             * Dropping is handled globally (useGlobalDrop) — these handlers
             * only drive the hover/drag-over look.
             */}
            <m.button
              type="button"
              className="player__empty-button"
              data-drag-active={dragActive ? '' : undefined}
              onClick={openPicker}
              onDragEnter={onDragEnter}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              whileTap={pressTap}
              transition={springs.press}
            >
              <m.span
                className="player__empty-circle"
                animate={{ scale: dragActive ? 1.05 : 1 }}
                whileHover={{ scale: 1.05 }}
                transition={springs.gentle}
              >
                <Plus size={18} />
              </m.span>
              <span className="player__empty-title">Drop photos here</span>
              <span className="player__empty-hint">or click to browse · JPG, PNG, HEIC, WebP</span>
              <span className="player__empty-note" aria-hidden="true">
                Stays on your device. Nothing is uploaded.
              </span>
            </m.button>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_TYPES}
              multiple
              hidden
              onChange={onInputChange}
            />
          </m.div>
        ) : current ? (
          <m.div
            key="content"
            className="player__content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.base }}
          >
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
          </m.div>
        ) : null}
      </AnimatePresence>
    </m.div>
  )
}
