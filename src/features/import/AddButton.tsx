import './AddButton.css'
import { Plus } from '../../app/icons.tsx'
import { ACCEPTED_TYPES, useImport } from './useImport.ts'

/** Figma: Add (10037:1218). */
export function AddButton() {
  const { inputRef, openPicker, onInputChange } = useImport()

  return (
    <>
      <button type="button" className="add" onClick={openPicker}>
        <Plus size={14} />
        <span>Add</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        multiple
        hidden
        onChange={onInputChange}
      />
    </>
  )
}
