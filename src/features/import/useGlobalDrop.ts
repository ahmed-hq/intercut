import { useEffect, useState } from 'react'
import { useProject } from '../../app/store.ts'
import { importFiles } from '../../lib/importFiles.ts'

/** A drag carrying files, as opposed to text or a link. */
function hasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}

/**
 * Drop images anywhere on the page. Returns whether a file drag is
 * currently over the window, so the caller can show a full-page overlay.
 */
export function useGlobalDrop(): boolean {
  const [active, setActive] = useState(false)
  const add = useProject((state) => state.add)
  const notify = useProject((state) => state.notify)

  useEffect(() => {
    let depth = 0

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      depth += 1
      setActive(true)
    }

    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
    }

    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setActive(false)
    }

    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      depth = 0
      setActive(false)
      void importFiles(Array.from(event.dataTransfer?.files ?? []), add, notify)
    }

    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [add, notify])

  return active
}
