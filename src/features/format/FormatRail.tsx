import { useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import './FormatRail.css'
import { FillIcon, FitIcon, RatioIcon } from '../../app/icons.tsx'
import { useProject } from '../../app/store.ts'
import { RATIOS, formatFrameSize } from '../../lib/ratio.ts'
import type { Ratio } from '../../lib/ratio.ts'
import { durations, pressTap, springs } from '../../styles/motion.ts'

/**
 * Figma: Format Rail (10037:1162) and its hover tooltip (10037:1186).
 *
 * Five ratio tiles drawn to their own shape, a hairline divider, then Fill
 * and Fit. The selected tile is a raised tone, not a ring. Hovering a ratio
 * shows the ratio and the pixels it exports at.
 */
export function FormatRail() {
  const ratio = useProject((state) => state.ratio)
  const fit = useProject((state) => state.fit)
  const setRatio = useProject((state) => state.setRatio)
  const setFit = useProject((state) => state.setFit)
  const [hovered, setHovered] = useState<Ratio | null>(null)

  return (
    // layout="position": the rail sits in flow beside the player, so a ratio
    // change moves it. Gliding on the player's own spring keeps it attached to
    // the player's animating edge instead of jumping ahead to its final spot.
    <m.div className="rail-wrap" layout="position" transition={springs.smooth}>
      <div className="rail" role="radiogroup" aria-label="Aspect ratio">
        {RATIOS.map((value) => (
          <m.button
            key={value}
            type="button"
            role="radio"
            aria-checked={value === ratio}
            aria-label={value}
            className="rail__tile"
            onClick={() => setRatio(value)}
            onMouseEnter={() => setHovered(value)}
            onMouseLeave={() => setHovered((current) => (current === value ? null : current))}
            onFocus={() => setHovered(value)}
            onBlur={() => setHovered((current) => (current === value ? null : current))}
            whileTap={pressTap}
            transition={springs.press}
          >
            {value === ratio && (
              <m.span layoutId="ratio-ring" className="rail__ring" transition={springs.smooth} />
            )}
            <RatioIcon ratio={value} />
          </m.button>
        ))}

        <span className="rail__divider" aria-hidden="true" />

        <m.button
          type="button"
          role="radio"
          aria-checked={fit === 'fill'}
          aria-label="Fill the frame"
          className="rail__tile"
          onClick={() => setFit('fill')}
          whileTap={pressTap}
          transition={springs.press}
        >
          {fit === 'fill' && (
            <m.span layoutId="fit-ring" className="rail__ring" transition={springs.smooth} />
          )}
          <FillIcon />
        </m.button>
        <m.button
          type="button"
          role="radio"
          aria-checked={fit === 'fit'}
          aria-label="Fit the whole photo"
          className="rail__tile"
          onClick={() => setFit('fit')}
          whileTap={pressTap}
          transition={springs.press}
        >
          {fit === 'fit' && (
            <m.span layoutId="fit-ring" className="rail__ring" transition={springs.smooth} />
          )}
          <FitIcon />
        </m.button>
      </div>

      <AnimatePresence>
        {hovered ? (
          <m.div
            className="rail__tooltip"
            role="tooltip"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: durations.fast }}
          >
            <span className="rail__tooltip-ratio">{hovered}</span>
            <span className="rail__tooltip-size tabular">{formatFrameSize(hovered)}</span>
          </m.div>
        ) : null}
      </AnimatePresence>
    </m.div>
  )
}
