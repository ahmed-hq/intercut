import './App.css'
import { TopBar } from './TopBar.tsx'
import { Canvas } from '../features/preview/Canvas.tsx'
import { Timeline } from '../features/timeline/Timeline.tsx'
import { DropOverlay } from '../features/import/DropOverlay.tsx'
import { useGlobalDrop } from '../features/import/useGlobalDrop.ts'

/**
 * The shell. Figma: "Desktop – v14 (Neat icons)" (10037:1139).
 *
 * Black page, 8px padding, three stacked regions: top bar, canvas (player +
 * format rail + transport) and the timeline panel.
 */
export function App() {
  const dragging = useGlobalDrop()

  return (
    <div className="app">
      <TopBar />
      <main className="app__main">
        <Canvas />
        <Timeline />
      </main>
      <DropOverlay active={dragging} />
    </div>
  )
}
