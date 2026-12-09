import './Canvas.css'
import glow from '../../assets/canvas-glow.png'
import { FormatRail } from '../format/FormatRail.tsx'
import { Player } from './Player.tsx'
import { Transport } from './Transport.tsx'
import { usePlaybackClock } from './usePlaybackClock.ts'
import { usePreloadImages } from './usePreloadImages.ts'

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
    <div className="canvas">
      <div className="canvas__glow" aria-hidden="true">
        <img src={glow} alt="" />
      </div>
      <section className="stage" aria-label="Preview">
        <div className="stage__balance" aria-hidden="true" />
        <Player />
        <FormatRail />
      </section>
      <Transport />
    </div>
  )
}
