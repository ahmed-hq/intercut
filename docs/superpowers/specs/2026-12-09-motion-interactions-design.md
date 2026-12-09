# INT-9 · Motion and interactions (motion.dev)

## Intent and why

Intercut's cuts, slider drags, and reorders currently either snap instantly
or animate via ad-hoc CSS transitions (`--duration-fast`/`--duration-base` +
`--ease-out` in `tokens.css`) and dnd-kit's own inline transform/transition.
INT-9 replaces the ad-hoc pieces with Motion (motion.dev) so every state
change — a clip moving, a duration growing, a format switching — reads as
physical and explains itself, without adding visual noise. The flat,
monochrome, no-border, no-shadow look is unchanged; this is purely how
things move, not how they look at rest.

## Goals

- Every interaction listed in the ticket (reorder, enter/exit, duration
  width, playhead, ratio/fit morph, rail tooltip + crop tiles, slider,
  press scale, empty-state morph, export progress/"Saved") is built with
  Motion.
- 60fps with 30+ clips; dropped frames checked and reported.
- Zero React re-renders in the timeline while the preview plays.
- `reducedMotion="user"` makes every one of the above instant/opacity-only.
- Initial bundle growth from Motion is measured and kept small via
  `LazyMotion` + `m` components.
- Export output (ffprobe-checked) is byte-for-byte unaffected — the export
  path never imports Motion.

## Non-goals / anti-goals

- No audio, no transitions between slides in the exported video, no
  timeline zoom, no new features.
- No layout or visual redesign — if a change would move a pixel at rest,
  it's out of scope.
- No new colors, borders, or shadows.
- Would still be a failure even if "working": any animation slower than
  ~400ms, any bounce on UI chrome, a timeline re-render during playback,
  or a bundle-size regression nobody measured.

## Constraints (from the ticket, settled)

- `npm install motion`, import from `"motion/react"`.
- `LazyMotion` with `domAnimation`, `domMax` only where a feature needs it
  (layout/drag), `m` components everywhere Motion is used.
- `MotionConfig reducedMotion="user"` wraps the app.
- One tokens file, `src/styles/motion.ts` — springs + durations, no magic
  numbers inline.
- Animate only `transform`/`opacity`, plus `width` for clip duration (the
  one deliberate layout animation).
- Interruptible everywhere. Springs for physical movement, short eased
  tweens for opacity. Nothing slower than ~400ms. No bounce on UI chrome;
  a touch of overshoot only on clip drop.
- Export path never touches Motion.

## Approach: clip reorder

**Decided: switch fully to Motion's `Reorder.Group`/`Reorder.Item`** (axis
`"x"`), replacing dnd-kit. This was the one open call in the ticket; the
user chose Motion over keeping dnd-kit.

What this changes concretely in `Track.tsx`/`Clip.tsx`:

- `DndContext`/`SortableContext`/`useSortable` go away. `Track` renders
  `Reorder.Group` (`as="div"`, `axis="x"`, `values={slides}`,
  `onReorder={...}`) and each `Clip` becomes a `Reorder.Item`.
- **Positioning moves from absolute pixels to flow.** `Reorder` is built
  for flow-based lists, and clips today are placed via `left: box.x` from
  `layoutClips`. Resolution: the clip row becomes a flex row with
  `gap: var(--clip-gap)` (the same `CLIP_GAP` constant `layoutClips`
  already uses), each `Clip` keeping only its `width` as an explicit
  value (the motion value from the duration-width section below). Flow
  position is then arithmetically identical to `layoutClips`'s cumulative
  width-plus-gap math, so the ruler/ticks/trim-handles/playhead overlay —
  which stays absolutely positioned on top and keeps reading
  `layoutClips`/`timeToX` directly, unchanged — doesn't drift from the
  clips underneath it. `track__inner`'s explicit width (`trackWidth`)
  still sizes that overlay's positioning context.
- **`reorder(from, to)` keeps its existing signature.** `Reorder.Group`'s
  `onReorder` hands back the whole new ordered array, not a `(from, to)`
  pair. Per the ticket's "keep this change scoped to this issue," and
  since CLAUDE.md documents `reorder(from, to)` as the store's action
  shape with `store.test.ts` exercising it directly, the store action is
  not changing. `Track`'s `onReorder` handler diffs the array `Reorder`
  returns against the current `slides` to recover the single moved index
  and calls the existing action unchanged.
- **Keyboard reordering simplifies to an immediate arrow-key swap** (no
  pick-up/move/drop step). Motion's `Reorder` has no keyboard path at
  all, so this is hand-built regardless; decided to keep it simple:
  arrow-left/right on `Clip`'s existing activator element calls
  `useProject`'s `reorder(index, index ± 1)` directly, independent of
  Motion's pointer-driven path, since the array mutation already lives in
  the store action, not in dnd-kit. This is an intentional, discussed
  change from today's two-step gesture, not an oversight.
- Drag stays scoped to the thumbnail, not the whole clip, via
  `useDragControls` + `dragListener={false}` on `Reorder.Item`, starting
  the drag from the thumbnail's `onPointerDown`. The remove button and
  duration chip keep their existing `stopPropagation` guards.
- While dragging (`Reorder.Item`'s `onDragStart`/`onDragEnd` or a local
  `isDragging` flag), the dragged clip gets a slight scale-up and
  `--surface-raised` tone; it settles into its slot with the `snappy`
  spring (the one place a touch of overshoot is allowed).

## Approach: duration-driven width

Two distinct cases per the ticket, told apart by one new piece of UI
state:

- **Continuous drag of the global slider** must follow with zero lag — a
  spring would visibly lag a fast drag. `DurationSlider`'s underlying
  `<input type="range">` sets a new store flag, `scrubbingDefault`, true
  on `pointerdown`/false on `pointerup` (mirrors the existing `notice`
  pattern — ephemeral UI state, not app data). While it's true, each
  clip's width motion value is set directly (`.set()`), not animated.
- **Any discrete change** — slider released, a per-clip override typed
  and committed, Reset — animates the width motion value with the
  `smooth` spring.

Each `Clip` holds `width`/`x` as motion values derived from its
`ClipBox` (already computed by `layoutClips`); an effect reacts to
`box.width`/`box.x` changes and either `.set()`s or `animate()`s them per
the rule above. This also produces "neighbors slide aside" for free: a
duration change anywhere re-flows every later clip's `x`, and each one's
own motion value picks up the new target through the same spring/direct
rule — no separate FLIP/layout-prop mechanism needed for this case.

## Approach: playhead

A new `Playhead` sub-component owns a single `useMotionValue(0)` for its
`left`. It does **not** read `time` through the `useProject` selector (the
cause of today's whole-`Track` re-render on every playback tick). Instead
it keeps a ref to the current `ClipBox[]` and subscribes directly to the
vanilla store:

```ts
useProject.subscribe((s) => s.time, (time) => x.set(timeToX(boxesRef.current, time)))
```

A vanilla `subscribe` callback is not a React render, so `Track` stops
needing `time` entirely and the timeline no longer re-renders during
playback. `.set()` (never `animate()`) gives both ticket requirements for
free: during playback it's called every rAF tick with a tiny delta, which
already reads as smooth motion at 60fps; on a click-to-select it's one
call to the new `time`, which is instant — i.e., "snaps."

## Approach: player ratio/fit morph + rail ring

- `Player`'s `.player` element gets Motion's `layout` prop (this is a
  genuine size change — aspect-ratio swap — not a position reflow we're
  already driving by hand, so FLIP is the right tool here) animated with
  `smooth`. This also covers "the drop target morphs into the player
  area": it's the same element in both states already (`Player.tsx`
  renders the empty button and the populated image inside one
  `.player` div), so `layout` alone animates any size change between them.
- The rail's selected-tile indicator becomes a `layoutId="rail-ring"`
  `m.span` absolutely positioned under whichever tile is active; Motion
  slides and resizes it between ratio tiles and the Fill/Fit tiles
  automatically.

## Other interactions (lower-risk, mechanical)

- **Enter/exit**: new clips wrapped in `AnimatePresence`, width+opacity
  grow in, staggered by `Math.min(index * STAGGER_STEP, STAGGER_CAP)` (both
  defined in `motion.ts`) so a 100-photo import doesn't take seconds.
  Removal collapses width to 0 before the clip leaves the DOM.
- **Format rail**: tooltip is an `AnimatePresence` fade+rise; Fill/Fit
  icons get a `smooth` crossfade/morph between states.
- **Slider**: thumb scales up on hover/press (`gentle`); clicking the
  value crossfades to the input (`durations.fast` tween); the
  "● N custom · Reset" note animates in/out with opacity + a small x-shift
  instead of popping.
- **Buttons/tiles**: a shared `press` spring (scale ~0.97) via
  `whileTap`, applied to every pressable element; hover stays a plain CSS
  tone transition (no movement), unchanged from today.
- **Export**: the existing width-based progress fill becomes a motion
  value animated smoothly rather than jumping per `setProgress` call; on
  success the label crossfades to "Saved" for a beat, then back.

## Motion tokens (`src/styles/motion.ts`), proposed values

```ts
export const springs = {
  // Clip drop only — the one place a touch of overshoot is allowed.
  snappy: { type: 'spring', stiffness: 500, damping: 30, mass: 0.5 },
  // Width/position re-flow, ratio/fit morph, rail ring.
  smooth: { type: 'spring', stiffness: 300, damping: 30, mass: 0.6 },
  // Small lifts: tooltip, slider thumb, custom-note.
  gentle: { type: 'spring', stiffness: 400, damping: 40, mass: 0.4 },
  // whileTap press-scale, shared by every pressable element.
  press: { type: 'spring', stiffness: 600, damping: 35, mass: 0.3 },
}
export const durations = { fast: 0.12, base: 0.2 } // seconds, for opacity tweens
export const ease = [0.2, 0, 0, 1] as const // mirrors tokens.css --ease-out
export const STAGGER_STEP = 0.02
export const STAGGER_CAP = 0.3
```

All four springs are critically/over-damped except `snappy`, which is
intentionally slightly underdamped (the ticket's one allowed overshoot).
Exact numbers are mine to tune during implementation against the 400ms/
no-bounce rules; the token *names* and *where each is used* are the part
that matters.

## What's left to the builder

- The exact `LazyMotion` feature split: the ticket says `domAnimation` by
  default, `domMax` only for layout/drag. `Reorder` and the player's
  `layout` prop need confirming against current motion.dev docs (the
  ticket warns the API moves) — load `domMax` for whichever of those
  actually requires it, nothing more.
- Per-element spring/duration tuning within the stated rules.
- Bundle-size reporting: `npm run build` before and after, comparing the
  gzipped JS total Vite prints; call out Motion's own chunk specifically
  since it's lazy-loaded off the initial bundle already via `ExportButton`'s
  dynamic import pattern — Motion itself loads eagerly (it drives on-screen
  UI, unlike the encoder), so the number that matters is the initial-bundle
  delta, not whether it's deferred.
- Verifying 60fps / dropped frames and the zero-timeline-re-render claim
  with the browser performance panel and React DevTools, per the ticket's
  "done when."
