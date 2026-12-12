import { useEffect, useState } from 'react'
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation } from 'motion/react'
import './App.css'
import { ShortcutsSheet } from './ShortcutsSheet.tsx'
import { TopBar } from './TopBar.tsx'
import { useProject } from './store.ts'
import { useShortcuts } from './useShortcuts.ts'
import { Canvas } from '../features/preview/Canvas.tsx'
import { Timeline } from '../features/timeline/Timeline.tsx'
import { DropOverlay } from '../features/import/DropOverlay.tsx'
import { useGlobalDrop } from '../features/import/useGlobalDrop.ts'
import { usePersistProject } from '../features/persistence/usePersistProject.ts'

/**
 * The shell. Figma: "Desktop – v14 (Neat icons)" (10037:1139).
 *
 * Black page, 8px padding, three stacked regions: top bar, canvas (player +
 * format rail + transport) and the timeline panel.
 */
export function App() {
  const dragging = useGlobalDrop()
  const [helpOpen, setHelpOpen] = useState(false)

  usePersistProject()
  useShortcuts(helpOpen, setHelpOpen)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.repeat) return
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      const target = event.target as HTMLElement | null
      // A focused button (play, a clip, Export...) also activates on Space;
      // let it do that instead of also toggling playback underneath it.
      if (target && ['INPUT', 'TEXTAREA', 'BUTTON', 'SELECT'].includes(target.tagName)) return
      const { slides, togglePlay } = useProject.getState()
      if (slides.length === 0) return
      event.preventDefault()
      togglePlay()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation} strict>
        <div className="app">
          <TopBar />
          <main className="app__main">
            <Canvas />
            <Timeline />
          </main>
          <AnimatePresence>{dragging ? <DropOverlay /> : null}</AnimatePresence>
          <AnimatePresence>
            {helpOpen ? <ShortcutsSheet onClose={() => setHelpOpen(false)} /> : null}
          </AnimatePresence>
        </div>
      </LazyMotion>
    </MotionConfig>
  )
}
