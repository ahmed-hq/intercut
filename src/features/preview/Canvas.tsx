import { LazyMotion } from 'motion/react'
import './Canvas.css'
import { Dither } from './Dither.tsx'
import { FormatRail } from '../format/FormatRail.tsx'
import { Player } from './Player.tsx'
import { Transport } from './Transport.tsx'
import { usePlaybackClock } from './usePlaybackClock.ts'
import { usePreloadImages } from './usePreloadImages.ts'
import { loadDomMax } from '../../styles/motion.ts'

/**
 * Figma: Canvas (10037:1157). The stage sits centered over a soft glow,
 * with the transport beneath it.
 *
 * The rail hangs to the right of the player, and an equal-width "balance"
 * spacer on the left keeps the player optically centered.
 */
export function Canvas() {
  usePlaybackClock()
  usePreloadImages()

  return (
    <LazyMotion features={loadDomMax} strict>
      <div className="canvas">
        <div className="canvas__glow" aria-hidden="true">
          <Dither
            waveColor="#a3a3a3"
            backgroundColor="#000000"
            ditherMode="bayer"
            colorNum={4}
            pixelSize={2}
            waveSpeed={0.05}
            waveFrequency={3}
            waveAmplitude={0.3}
            mouseEffect="erase"
            mouseRadius={0.25}
            mouseStrength={0.35}
          />
        </div>
        <section className="stage" aria-label="Preview">
          <div className="stage__balance" aria-hidden="true" />
          <Player />
          <FormatRail />
        </section>
        <Transport />
      </div>
    </LazyMotion>
  )
}
