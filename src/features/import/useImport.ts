import { useCallback, useRef } from 'react'
import { useProject } from '../../app/store.ts'

/** Only images, and only formats a browser can decode into a canvas. */
export const ACCEPTED_TYPES = 'image/png,image/jpeg,image/webp,image/avif,image/gif'

function imagesOnly(files: FileList | null): File[] {
  return Array.from(files ?? []).filter((file) => file.type.startsWith('image/'))
}

/**
 * Opening the file picker and handling a drop. Files are read in the browser
 * only — nothing is uploaded anywhere.
 */
export function useImport() {
  const add = useProject((state) => state.add)
  const inputRef = useRef<HTMLInputElement>(null)

  const openPicker = useCallback(() => inputRef.current?.click(), [])

  const onInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      add(imagesOnly(event.target.files))
      event.target.value = ''
    },
    [add],
  )

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault()
      add(imagesOnly(event.dataTransfer.files))
    },
    [add],
  )

  const onDragOver = useCallback((event: React.DragEvent) => event.preventDefault(), [])

  return { inputRef, openPicker, onInputChange, onDrop, onDragOver }
}
