import { m } from 'motion/react'
import './AddButton.css'
import { Plus } from '../../app/icons.tsx'
import { pressTap, springs } from '../../styles/motion.ts'
import { ACCEPTED_TYPES, useImport } from './useImport.ts'

/** Figma: Add (10037:1218). */
export function AddButton() {
  const { inputRef, openPicker, onInputChange } = useImport()

  return (
    <>
      <m.button
        type="button"
        className="add"
        onClick={openPicker}
        whileTap={pressTap}
        transition={springs.press}
      >
        <Plus size={14} />
        <span>Add</span>
      </m.button>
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
