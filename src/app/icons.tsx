/**
 * Icons.
 *
 * The glyph icons — download, previous, next, play, plus — come from
 * @neaticons/react (Rounded Line, 1.5px stroke on a 24px grid). These are the
 * same vectors the Figma file uses: its icon components are instances of the
 * Neat Icons set, and their path data matches the package exactly.
 *
 * The shape icons — the five ratio tiles, Fill, Fit and the brand glyph — are
 * drawn in Figma, not part of any icon set. Their path data below is the
 * verbatim export (see src/assets/*.svg), with the baked hex swapped for
 * currentColor so the tiles can change color with their state.
 */

import type { NeatIconProps } from '@neaticons/react'

export { Close, Download, Expand, Minus, MoreHorizontal, Next, Plus, Previous } from '@neaticons/react'
export { Play as PlaySolid, Pause as PauseSolid } from '@neaticons/react/rounded-solid'

import type { Ratio } from '../lib/ratio.ts'

type ShapeIconProps = { size?: number; className?: string }

/** The 18px rounded rectangle each ratio tile shows, drawn to that shape. */
const RATIO_PATHS: Record<Ratio, string> = {
  '9:16':
    'M6.4125 0.675H11.5875C12.5816 0.675 13.3875 1.48089 13.3875 2.475V15.525C13.3875 16.5191 12.5816 17.325 11.5875 17.325H6.4125C5.41839 17.325 4.6125 16.5191 4.6125 15.525V2.475C4.6125 1.48089 5.41839 0.675 6.4125 0.675Z',
  '4:5':
    'M4.275 0.675H13.725C14.7191 0.675 15.525 1.48089 15.525 2.475V15.525C15.525 16.5191 14.7191 17.325 13.725 17.325H4.275C3.28089 17.325 2.475 16.5191 2.475 15.525V2.475C2.475 1.48089 3.28089 0.675 4.275 0.675Z',
  '1:1':
    'M3.6 1.8H14.4C15.3941 1.8 16.2 2.60589 16.2 3.6V14.4C16.2 15.3941 15.3941 16.2 14.4 16.2H3.6C2.60589 16.2 1.8 15.3941 1.8 14.4V3.6C1.8 2.60589 2.60589 1.8 3.6 1.8Z',
  '4:3':
    'M2.475 2.925H15.525C16.5191 2.925 17.325 3.73089 17.325 4.725V13.275C17.325 14.2691 16.5191 15.075 15.525 15.075H2.475C1.48089 15.075 0.675 14.2691 0.675 13.275V4.725C0.675 3.73089 1.48089 2.925 2.475 2.925Z',
  '16:9':
    'M2.475 4.6125H15.525C16.5191 4.6125 17.325 5.41839 17.325 6.4125V11.5875C17.325 12.5816 16.5191 13.3875 15.525 13.3875H2.475C1.48089 13.3875 0.675 12.5816 0.675 11.5875V6.4125C0.675 5.41839 1.48089 4.6125 2.475 4.6125Z',
}

function Shape({ size = 18, className, children }: ShapeIconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export function RatioIcon({ ratio, ...props }: ShapeIconProps & { ratio: Ratio }) {
  return (
    <Shape {...props}>
      <path d={RATIO_PATHS[ratio]} stroke="currentColor" strokeWidth={1.35} />
    </Shape>
  )
}

/** Fill: a solid square — the photo covers the frame. */
export function FillIcon(props: ShapeIconProps) {
  return (
    <Shape {...props}>
      <path
        d="M12.9375 2.8125H5.0625C3.81986 2.8125 2.8125 3.81986 2.8125 5.0625V12.9375C2.8125 14.1801 3.81986 15.1875 5.0625 15.1875H12.9375C14.1801 15.1875 15.1875 14.1801 15.1875 12.9375V5.0625C15.1875 3.81986 14.1801 2.8125 12.9375 2.8125Z"
        fill="currentColor"
      />
    </Shape>
  )
}

/** Fit: a smaller block inside an outline — the whole photo, letterboxed. */
export function FitIcon(props: ShapeIconProps) {
  return (
    <Shape {...props}>
      <path
        d="M5.175 2.925H12.825C14.0676 2.925 15.075 3.93236 15.075 5.175V12.825C15.075 14.0676 14.0676 15.075 12.825 15.075H5.175C3.93236 15.075 2.925 14.0676 2.925 12.825V5.175C2.925 3.93236 3.93236 2.925 5.175 2.925Z"
        stroke="currentColor"
        strokeWidth={1.35}
      />
      <path
        d="M11.475 6.75H6.525C6.02794 6.75 5.625 7.15294 5.625 7.65V10.35C5.625 10.8471 6.02794 11.25 6.525 11.25H11.475C11.9721 11.25 12.375 10.8471 12.375 10.35V7.65C12.375 7.15294 11.9721 6.75 11.475 6.75Z"
        fill="currentColor"
      />
    </Shape>
  )
}

/** Three bars — the mark in the top bar. Always sits on the off-white pill. */
export function BrandGlyph({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M3 3H2.14286C1.66947 3 1.28571 3.38376 1.28571 3.85714V8.14286C1.28571 8.61624 1.66947 9 2.14286 9H3C3.47339 9 3.85714 8.61624 3.85714 8.14286V3.85714C3.85714 3.38376 3.47339 3 3 3Z"
        fill="currentColor"
        fillOpacity="0.4"
      />
      <path
        d="M6.42857 1.71429H5.57143C5.09804 1.71429 4.71429 2.09804 4.71429 2.57143V9.42857C4.71429 9.90196 5.09804 10.2857 5.57143 10.2857H6.42857C6.90196 10.2857 7.28571 9.90196 7.28571 9.42857V2.57143C7.28571 2.09804 6.90196 1.71429 6.42857 1.71429Z"
        fill="currentColor"
      />
      <path
        d="M9.85714 3H9C8.52661 3 8.14286 3.38376 8.14286 3.85714V8.14286C8.14286 8.61624 8.52661 9 9 9H9.85714C10.3305 9 10.7143 8.61624 10.7143 8.14286V3.85714C10.7143 3.38376 10.3305 3 9.85714 3Z"
        fill="currentColor"
        fillOpacity="0.4"
      />
    </svg>
  )
}

export type { NeatIconProps }
