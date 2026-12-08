import './ExportButton.css'
import { Download } from '../../app/icons.tsx'
import { useProject } from '../../app/store.ts'

/**
 * Figma: Export (10037:1150). The one off-white surface in the UI.
 *
 * Placeholder: the encoder (WebCodecs H.264 + Mediabunny) is lazy-loaded
 * here in a later issue, so nothing heavy is imported yet.
 */
export function ExportButton() {
  const slideCount = useProject((state) => state.slides.length)

  return (
    <button type="button" className="export" disabled={slideCount === 0}>
      <Download size={16} />
      <span className="export__label">Export MP4</span>
      <kbd className="export__kbd">⌘E</kbd>
    </button>
  )
}
