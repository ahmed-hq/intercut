import { useRef, useState } from 'react'
import './Timeline.css'
import { TimelineHeader } from './TimelineHeader.tsx'
import { Track, type TrackHandle } from './Track.tsx'
import { MAX_PX_PER_SECOND, MIN_PX_PER_SECOND, PX_PER_SECOND } from '../../lib/track.ts'

/** Figma: Timeline (10037:1204). A panel holding the header and the track. */
export function Timeline() {
  const trackRef = useRef<TrackHandle>(null)
  const [zoom, setZoom] = useState({ pxPerSecond: PX_PER_SECOND, isFit: true })

  return (
    <section className="timeline" aria-label="Timeline">
      <TimelineHeader
        pxPerSecond={zoom.pxPerSecond}
        zoomMin={MIN_PX_PER_SECOND}
        zoomMax={MAX_PX_PER_SECOND}
        isZoomFit={zoom.isFit}
        onZoomIn={() => trackRef.current?.zoomIn()}
        onZoomOut={() => trackRef.current?.zoomOut()}
        onZoomFit={() => trackRef.current?.zoomToFit()}
      />
      <Track ref={trackRef} onZoomChange={setZoom} />
    </section>
  )
}
