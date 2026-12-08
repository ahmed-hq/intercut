import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles/tokens.css'
import { App } from './app/App.tsx'
import { useProject } from './app/store.ts'

const root = document.getElementById('root')
if (!root) throw new Error('#root is missing from index.html')

// Dev only: lets the browser console (and screenshot tooling) drive state
// while the timeline's own interactions are still being built.
if (import.meta.env.DEV) {
  ;(globalThis as unknown as { __store: typeof useProject }).__store = useProject
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
