import { useState } from 'react'
import './FormatRail.css'
import { FillIcon, FitIcon, RatioIcon } from '../../app/icons.tsx'
import { useProject } from '../../app/store.ts'
import { RATIOS, formatFrameSize } from '../../lib/ratio.ts'
import type { Ratio } from '../../lib/ratio.ts'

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
    <div className="rail-wrap">
      <div className="rail" role="radiogroup" aria-label="Aspect ratio">
        {RATIOS.map((value) => (
          <button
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
          >
            <RatioIcon ratio={value} />
          </button>
        ))}

        <span className="rail__divider" aria-hidden="true" />

        <button
          type="button"
          role="radio"
          aria-checked={fit === 'fill'}
          aria-label="Fill the frame"
          className="rail__tile"
          onClick={() => setFit('fill')}
        >
          <FillIcon />
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={fit === 'fit'}
          aria-label="Fit the whole photo"
          className="rail__tile"
          onClick={() => setFit('fit')}
        >
          <FitIcon />
        </button>
      </div>

      {hovered ? (
        <div className="rail__tooltip" role="tooltip">
          <span className="rail__tooltip-ratio">{hovered}</span>
          <span className="rail__tooltip-size tabular">{formatFrameSize(hovered)}</span>
        </div>
      ) : null}
    </div>
  )
}
