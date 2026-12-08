import './TopBar.css'
import { BrandGlyph } from './icons.tsx'
import { ExportButton } from '../features/export/ExportButton.tsx'

/** Figma: Top Bar (10037:1140). Mark + "Slideshow / Untitled", Export right. */
export function TopBar() {
  return (
    <header className="topbar">
      <div className="topbar__brand">
        <span className="topbar__mark">
          <BrandGlyph />
        </span>
        <span className="topbar__product">Slideshow</span>
        <span className="topbar__sep">/</span>
        <span className="topbar__project">Untitled</span>
      </div>
      <ExportButton />
    </header>
  )
}
