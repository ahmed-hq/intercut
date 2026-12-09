# INT-3 Timeline: durations and reorder — Design

## Intent

The timeline shows the rhythm of the video and is where all timing is controlled. INT-1/INT-2 already built the track's static shell (thumbnail, number badge, duration chip, a non-interactive ruler and playhead placeholder for INT-5). INT-3 makes the remaining controls real: clip width tracks duration with a floor so short clips stay legible, the duration chip becomes editable per clip, clips reorder by drag (mouse and keyboard), and the header's "Each image" control becomes a reusable, typeable `Slider`.

## Goals

- Clip width visibly follows duration, with a 64px floor so very short clips don't collapse to a sliver.
- A clip's chip is editable in place; empty or "default" clears its override.
- Clips reorder via drag (mouse) and via keyboard (dnd-kit's keyboard sensor); numbers renumber after a drop.
- The "Each image" slider covers 0.1–3s in 0.1s steps, and its value is click-to-type.
- Reset and the custom count keep behaving exactly as today (unchanged logic, just a wider slider range).

## Non-goals / anti-goals

- Trim-handle dragging, multi-select, a total-length target, a live time ruler, edge auto-scroll while dragging, and the playhead are out of scope (later tickets, INT-5 for the playhead).
- No change to the ruler/tick/playhead pixel math beyond what the width floor forces.
- No new test infrastructure (no jsdom/RTL) — this repo unit-tests `src/lib` only; UI logic stays simple enough to not need it.

## Constraint found during recon

`track.ts`'s ruler math (`timeToX`, `rulerMarks`) assumes every clip's pixel width is exactly `duration × 200`. A 64px minimum width breaks that assumption below 0.32s durations (reachable now that the slider's floor is 0.1s).

## Approach chosen

Floor feeds the layout: `layoutClips` computes `width = max(duration × 200, 64)` and advances `x` by that floored width, so clips always tile without overlapping. The ruler/tick/playhead math is left untouched (still pure `time × 200 + gaps`), which is correct everywhere except inside a clip under 0.32s, where ticks drift slightly from that clip's edges. That component is a static placeholder (INT-5 wires it up), so the drift is invisible today and is an accepted, documented tradeoff rather than a silent bug.

Alternative considered: make the floor cosmetic only (CSS `min-width`, geometry untouched). Rejected — it lets two short adjacent clips visually overlap, which reads as broken, whereas the ruler drift is inert.

## Other decisions

- **Reusable `Slider`**: extract the current `DurationSlider` markup/behavior into `src/features/timeline/Slider.tsx` (generic: label, value, min, max, step, format, onChange), with click-to-type added. `DurationSlider` becomes a thin wrapper. Width stays hardcoded at 240px internally — there's one consumer today (YAGNI).
- **Editable chip**: lives on a newly extracted `Clip` component (`src/features/timeline/Clip.tsx`), pulled out of `Track.tsx` so each clip can own its own `useSortable` hook call (dnd-kit requires one hook call per item, which means one component instance per item, not a hook call inside `Track`'s `.map`). Parsing ("default"/empty clears, else seconds) is a pure, unit-tested function in `src/lib/duration.ts`.
- **Drag reorder**: `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`, added as new dependencies. `PointerSensor` gets a small activation distance so clicks on the chip/select/remove controls aren't swallowed by drag start. Reordering is restricted to the horizontal axis with a small local modifier (no `@dnd-kit/modifiers` dependency needed for one axis lock).
