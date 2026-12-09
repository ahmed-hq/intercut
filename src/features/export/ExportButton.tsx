import { useEffect, useState } from 'react'
import { m } from 'motion/react'
import './ExportButton.css'
import { Download } from '../../app/icons.tsx'
import { useProject } from '../../app/store.ts'
import { exportFileName } from '../../lib/exportPlan.ts'
import { pressTap, springs } from '../../styles/motion.ts'
import { ExportUnsupportedError } from './errors.ts'

/**
 * Figma: Export (10037:1150). The one off-white surface in the UI.
 *
 * The encoder (WebCodecs H.264 + Mediabunny) is dynamic-imported here, only
 * once Export is clicked, so it never reaches the initial bundle.
 */
export function ExportButton() {
  const slides = useProject((state) => state.slides)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const ratio = useProject((state) => state.ratio)
  const fit = useProject((state) => state.fit)
  const notify = useProject((state) => state.notify)
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState(0)

  async function runExport() {
    if (exporting || slides.length === 0) return
    setExporting(true)
    setProgress(0)
    try {
      const { encodeSlideshow } = await import('./encoder.ts')
      const blob = await encodeSlideshow({ slides, defaultDuration, ratio, fit }, setProgress)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = exportFileName()
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      if (err instanceof ExportUnsupportedError) {
        notify(err.message)
      } else {
        console.error(err)
        notify('Export failed. Try again.')
      }
    } finally {
      setExporting(false)
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'e') return
      event.preventDefault()
      void runExport()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides, defaultDuration, ratio, fit, exporting])

  return (
    <m.button
      type="button"
      className="export"
      disabled={exporting || slides.length === 0}
      onClick={() => void runExport()}
      whileTap={pressTap}
      transition={springs.press}
    >
      {exporting ? (
        <span className="export__fill" style={{ width: `${progress * 100}%` }} aria-hidden="true" />
      ) : null}
      <Download size={16} />
      <span className="export__label">
        {exporting ? `Exporting… ${Math.round(progress * 100)}%` : 'Export MP4'}
      </span>
      {exporting ? null : <kbd className="export__kbd">⌘E</kbd>}
    </m.button>
  )
}
