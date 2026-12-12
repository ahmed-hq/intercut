/**
 * Keeps the project in IndexedDB, on this device only.
 *
 * On mount, loads whatever was saved last and restores it (recreating
 * object URLs for the stored Blobs and regenerating thumbnails — see
 * `restore` in store.ts). After that, every tracked edit (the same fields
 * undo/redo covers — see `ProjectSnapshot`) schedules a debounced save, so a
 * continuous gesture like a slider drag writes once, not on every tick.
 */

import { useEffect } from 'react'
import { useProject, type Slide } from '../../app/store.ts'
import { fromPersisted, toPersisted } from '../../lib/persistence.ts'
import { loadProject, saveProject } from './db.ts'

const PERSIST_DEBOUNCE_MS = 400

export function usePersistProject() {
  useEffect(() => {
    let cancelled = false
    void loadProject().then((record) => {
      if (cancelled || !record) return
      const restored = fromPersisted(record)
      const slides: Slide[] = restored.slides.map((slide) => ({
        id: slide.id,
        file: slide.file,
        url: URL.createObjectURL(slide.file),
        override: slide.override,
      }))
      useProject.getState().restore({ ...restored, slides })
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = useProject.subscribe((state, previous) => {
      if (state.history.present === previous.history.present) return
      if (timeout !== undefined) clearTimeout(timeout)
      timeout = setTimeout(() => {
        void saveProject(toPersisted(state.history.present)).catch((err: unknown) => {
          console.error('Failed to save project', err)
          useProject.getState().notify('Could not save — storage might be full. Your changes stay in this tab.')
        })
      }, PERSIST_DEBOUNCE_MS)
    })
    return () => {
      if (timeout !== undefined) clearTimeout(timeout)
      unsubscribe()
    }
  }, [])
}
