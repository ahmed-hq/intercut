import { useCallback, useRef } from 'react'
import { useProject } from '../../app/store.ts'
import { importFiles } from '../../lib/importFiles.ts'

/** Only images, and only formats a browser can decode into a canvas. */
export const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,image/heic,image/heif'

/**
 * Opening the file picker. Files are read in the browser only — nothing is
 * uploaded anywhere.
 */
export function useImport() {
  const add = useProject((state) => state.add)
  const notify = useProject((state) => state.notify)
  const inputRef = useRef<HTMLInputElement>(null)

  const openPicker = useCallback(() => inputRef.current?.click(), [])

  const onInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? [])
      event.target.value = ''
      void importFiles(files, add, notify)
    },
    [add, notify],
  )

  return { inputRef, openPicker, onInputChange }
}
