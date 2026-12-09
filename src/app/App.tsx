import { useEffect } from 'react'
import './App.css'
import { TopBar } from './TopBar.tsx'
import { useProject } from './store.ts'
import { Canvas } from '../features/preview/Canvas.tsx'
import { Timeline } from '../features/timeline/Timeline.tsx'

/**
 * The shell. Figma: "Desktop – v14 (Neat icons)" (10037:1139).
 *
 * Black page, 8px padding, three stacked regions: top bar, canvas (player +
 * format rail + transport) and the timeline panel.
 */
export function App() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space') return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return
      const { slides, togglePlay } = useProject.getState()
      if (slides.length === 0) return
      event.preventDefault()
      togglePlay()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="app">
      <TopBar />
      <main className="app__main">
        <Canvas />
        <Timeline />
      </main>
    </div>
  )
}
