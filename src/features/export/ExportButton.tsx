import { useEffect, useState } from 'react'
import { AnimatePresence, animate, m, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import './ExportButton.css'
import { Download } from '../../app/icons.tsx'
import { useProject } from '../../app/store.ts'
import { exportFileName } from '../../lib/exportPlan.ts'
import { durations, ease, pressTap, springs } from '../../styles/motion.ts'
import { ExportUnsupportedError } from './errors.ts'

/**
 * Figma: Export (10037:1150). The one off-white surface in the UI.
 *
 * The encoder (WebCodecs H.264 + Mediabunny) is dynamic-imported here, only
 * once Export is clicked, so it never reaches the initial bundle.
 */
export function ExportButton() {
  const slides = useProject((state) => state.slides)
  const name = useProject((state) => state.name)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const ratio = useProject((state) => state.ratio)
  const fit = useProject((state) => state.fit)
  const notify = useProject((state) => state.notify)
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [saved, setSaved] = useState(false)
  const progressX = useMotionValue(0)
  const reducedMotion = useReducedMotion()
  const width = useTransform(progressX, (v) => `${v}%`)

  useEffect(() => {
    if (reducedMotion) progressX.set(progress * 100)
    else void animate(progressX, progress * 100, { duration: durations.base, ease })
  }, [progress, reducedMotion, progressX])

  async function runExport() {
    if (exporting || slides.length === 0) return
    // The fill still holds the last run's 100%. Snap it to empty (jump also
    // stops any in-flight tween) so the effect's animate-to-0 below is a
    // no-op, not a visible drain from full.
    progressX.jump(0)
    setExporting(true)
    setProgress(0)
    try {
      const { encodeSlideshow } = await import('./encoder.ts')
      const blob = await encodeSlideshow({ slides, defaultDuration, ratio, fit }, setProgress)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = exportFileName(name)
      a.click()
      URL.revokeObjectURL(url)
      setSaved(true)
      setTimeout(() => setSaved(false), 1200)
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
      {exporting ? <m.span className="export__fill" style={{ width }} aria-hidden="true" /> : null}
      <Download size={16} />
      <AnimatePresence mode="wait">
        {exporting ? (
          <m.span
            key="exporting"
            className="export__label"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.fast }}
          >
            {`Exporting… ${Math.round(progress * 100)}%`}
          </m.span>
        ) : saved ? (
          <m.span
            key="saved"
            className="export__label"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.fast }}
          >
            Saved
          </m.span>
        ) : (
          <m.span
            key="export-mp4"
            className="export__label"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.fast }}
          >
            Export MP4
          </m.span>
        )}
      </AnimatePresence>
      {exporting ? null : <kbd className="export__kbd">⌘E</kbd>}
    </m.button>
  )
}
