import { useState } from 'react'
import './Dropzone.css'
import { Plus } from '../../app/icons.tsx'
import { ACCEPTED_TYPES, useImport } from './useImport.ts'

/**
 * The empty track. Not in the Figma frame, which shows a loaded project —
 * built from the same tones and the same control shapes.
 */
export function Dropzone() {
  const { inputRef, openPicker, onInputChange, onDrop, onDragOver } = useImport()
  const [over, setOver] = useState(false)

  return (
    <div
      className="dropzone"
      data-over={over ? '' : undefined}
      onDragOver={(event) => {
        onDragOver(event)
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        onDrop(event)
        setOver(false)
      }}
    >
      <button type="button" className="dropzone__button" onClick={openPicker}>
        <Plus size={14} />
        <span>Drop images here, or click to choose</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        multiple
        hidden
        onChange={onInputChange}
      />
    </div>
  )
}
