import './Timeline.css'
import { TimelineHeader } from './TimelineHeader.tsx'
import { Track } from './Track.tsx'

/** Figma: Timeline (10037:1204). A panel holding the header and the track. */
export function Timeline() {
  return (
    <section className="timeline" aria-label="Timeline">
      <TimelineHeader />
      <Track />
    </section>
  )
}
