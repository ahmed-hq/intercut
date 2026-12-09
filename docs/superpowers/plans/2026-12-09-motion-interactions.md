# INT-9 · Motion and interactions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Intercut's ad-hoc CSS transitions and dnd-kit reorder with Motion (motion.dev), so every state change (reorder, duration edit, ratio switch, playback, import/remove, export) reads as physical, while the flat monochrome look and the exported MP4 stay byte-for-byte unchanged.

**Architecture:** One global `MotionConfig`/`LazyMotion(domAnimation)` shell at the app root, with a second, narrower `LazyMotion(domMax)` scope wherever layout/drag is actually used (the track's `Reorder.Group` and the canvas's `layout`/`layoutId` morphs). One tokens file (`src/styles/motion.ts`) is the only place spring/duration/stagger numbers live. Two places that today cause unnecessary React re-renders (the playhead, the duration-driven clip width while the slider is dragged) move to Motion values driven outside React state. The export path (`src/features/export/**`) is untouched and never imports Motion.

**Tech Stack:** React 19, TypeScript (strict), Zustand 5, Motion (`motion/react`), Vite/Vitest. No new test-runner infra — this repo's tests are Vitest `node`-environment unit tests of `src/lib/*.ts` only (no React component test harness exists); UI/motion wiring is verified by `npm run build`/`lint`/`typecheck` plus manual browser checks, consistent with how the rest of the app's components (none of which have tests) are already verified.

**Spec:** `docs/superpowers/specs/2026-12-09-motion-interactions-design.md`

## Global Constraints

- `npm install motion`; import from `"motion/react"` only — never `framer-motion`.
- `LazyMotion` + `m` components everywhere Motion touches the DOM; `domAnimation` is the default feature set, `domMax` only for the subtrees that need layout/drag (the track's reorder, the canvas's player/rail morphs).
- `MotionConfig reducedMotion="user"` wraps the whole app, in `src/app/App.tsx`.
- Every spring/duration/stagger value is a named export from `src/styles/motion.ts` — no magic numbers inline in any component.
- Animate only `transform` and `opacity`, plus `width` for clip duration (the one deliberate layout animation). Never animate `background`/`color` with Motion — tone changes stay instant CSS, as they are today.
- Nothing animates slower than ~400ms. No bounce anywhere except the clip-drop settle (`springs.snappy`, intentionally slightly underdamped).
- `src/features/export/**` (`encoder.ts`, `errors.ts`, `exportPlan.ts`, `frame.ts`, `decodeLimit.ts`) must never import `"motion/react"` or `"motion"`.
- The store's `reorder(from: number, to: number): void` action signature does not change.
- No layout/visual-at-rest change, no new colors/borders/shadows, no new features (audio, video transitions, timeline zoom).

## Review Focus

- **Reduced-motion users get instant/opacity-only behavior even where Motion is driven imperatively**, not just through declarative `m` props. `MotionConfig`'s `reducedMotion="user"` covers `m` component props automatically, but the two places this plan calls `animate()` directly on a bare `MotionValue` (clip width, export progress fill) do not get that for free — each must check `useReducedMotion()` itself and `.set()` instead of `animate()` when true.
- **A single continuous drag fires `Reorder.Group`'s `onReorder` many times, not once at drop** — the array-diff recovery (`diffReorder`) must keep producing the correct `(from, to)` pair across a rapid sequence of intermediate arrays, not just a single before/after pair, or a fast drag silently corrupts slide order.
- **Zero or one clip must not crash the new reorder path** — `Reorder.Group` with an empty or single-item `values` array, and `diffReorder` called with empty/identical arrays.
- **A 100+ photo bulk import must not take seconds to finish entering** — the per-clip stagger delay must actually cap, not grow linearly with index.
- **The export bundle must never pull in Motion, even transitively** — this is an explicit ticket rule and the easiest one to violate by accident (e.g. importing a shared type from a file that also imports `motion/react`).

---

## Task 1: Motion tokens (`src/styles/motion.ts`)

**Files:**
- Create: `src/styles/motion.ts`
- Test: `src/styles/motion.test.ts`

**Interfaces:**
- Produces: `springs: { snappy, smooth, gentle, press }` (each a Motion `Transition` of `{ type: 'spring', stiffness, damping, mass }`), `durations: { fast: number; base: number }` (seconds), `ease: readonly [number, number, number, number]`, `STAGGER_STEP: number`, `STAGGER_CAP: number`, `staggerDelay(index: number): number`, `pressTap: { scale: number }`. Every later task imports from here — these are the only names to use.

- [ ] **Step 0: Capture the pre-Motion bundle baseline**

Run: `npm run build`
Record the gzip size Vite prints for the entry JS chunk (the one `dist/index.html`'s `<script type="module">` loads) and the total `dist` JS gzip size. Keep these numbers for Task 13's bundle-size report — nothing to commit here, just note them (e.g. in your own scratch notes).

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { durations, springs, staggerDelay, STAGGER_CAP } from './motion.ts'

describe('motion tokens', () => {
  it('keeps every spring except snappy critically or over damped (no bounce)', () => {
    for (const [name, spring] of Object.entries(springs)) {
      if (name === 'snappy') continue
      const critical = 2 * Math.sqrt(spring.stiffness! * spring.mass!)
      expect(spring.damping!).toBeGreaterThanOrEqual(critical)
    }
  })

  it('leaves snappy slightly underdamped — the one allowed overshoot', () => {
    const { stiffness, damping, mass } = springs.snappy
    const critical = 2 * Math.sqrt(stiffness! * mass!)
    expect(damping!).toBeLessThan(critical)
  })

  it('keeps every tween duration under 400ms', () => {
    expect(durations.fast).toBeLessThanOrEqual(0.4)
    expect(durations.base).toBeLessThanOrEqual(0.4)
  })

  it('caps the stagger so a large import does not take seconds', () => {
    expect(staggerDelay(0)).toBe(0)
    expect(staggerDelay(1000)).toBe(STAGGER_CAP)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/styles/motion.test.ts`
Expected: FAIL — `src/styles/motion.ts` does not exist yet.

- [ ] **Step 3: Implement `src/styles/motion.ts`**

Use exactly these values (from the design doc):

```ts
export const springs = {
  snappy: { type: 'spring', stiffness: 500, damping: 30, mass: 0.5 },
  smooth: { type: 'spring', stiffness: 300, damping: 30, mass: 0.6 },
  gentle: { type: 'spring', stiffness: 400, damping: 40, mass: 0.4 },
  press: { type: 'spring', stiffness: 600, damping: 35, mass: 0.3 },
} as const
export const durations = { fast: 0.12, base: 0.2 } as const
export const ease = [0.2, 0, 0, 1] as const
export const STAGGER_STEP = 0.02
export const STAGGER_CAP = 0.3
export const pressTap = { scale: 0.97 } as const

export function staggerDelay(index: number): number {
  return Math.min(index * STAGGER_STEP, STAGGER_CAP)
}
```

(Motion is not installed yet at this point in the task — Step 5 installs it — so `motion.ts` must not import anything from `"motion/react"` here. A plain `as const` object literal is enough: it satisfies this test, and it structurally matches Motion's `Transition` type closely enough that later tasks passing `springs.smooth` etc. as a `transition` prop to an `m` component will typecheck without `motion.ts` itself needing a Motion import.)

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/styles/motion.test.ts`
Expected: PASS

- [ ] **Step 5: Install Motion and commit**

```bash
npm install motion
git add package.json package-lock.json src/styles/motion.ts src/styles/motion.test.ts
git commit -m "feat: add Motion dependency and motion tokens"
```

---

## Task 2: App-level LazyMotion + MotionConfig shell

**Files:**
- Modify: `src/app/App.tsx`

**Interfaces:**
- Consumes: nothing new from this plan.
- Produces: every component under `<App>` can use `m` components and gestures (`whileTap`, `whileHover`, `AnimatePresence`) for free. Layout/drag (`domMax`) is **not** provided here — Tasks 5 and 8 add their own narrower `LazyMotion(domMax)` scopes where needed.

- [ ] **Step 1: Wrap the app in `MotionConfig` + `LazyMotion(domAnimation)`**

In `src/app/App.tsx`, import `LazyMotion, MotionConfig, domAnimation` from `"motion/react"` and wrap the existing returned JSX (the outer `<div className="app">...</div>`) in:

```tsx
<MotionConfig reducedMotion="user">
  <LazyMotion features={domAnimation} strict>
    {/* existing app markup, unchanged */}
  </LazyMotion>
</MotionConfig>
```

`strict` is on deliberately: it throws if any component in the tree renders a bare `motion.*` element instead of `m.*`, catching an accidental full-bundle import early.

- [ ] **Step 2: Verify**

Run: `npm run dev`, open the app. Expected: loads and behaves exactly as before (nothing uses `m`/Motion yet) — this step only proves the provider wrapper itself doesn't break rendering.
Run: `npm run typecheck && npm run lint`
Expected: both pass.

- [ ] **Step 3: Commit**

```bash
git add src/app/App.tsx
git commit -m "feat: wrap the app in MotionConfig and a LazyMotion(domAnimation) shell"
```

---

## Task 3: `diffReorder` — recover a single move from Motion's reordered array

**Files:**
- Modify: `src/lib/reorder.ts`
- Test: `src/lib/reorder.test.ts`

**Interfaces:**
- Produces: `diffReorder<T>(previous: readonly T[], next: readonly T[]): { from: number; to: number } | null`. `Track`'s `Reorder.Group.onReorder` (Task 5) is the only consumer: it calls `diffReorder(slides, next)` and, if non-null, calls the existing `reorder(from, to)` store action — the store action itself does not change.
- Comparison is by reference (`===`), since `Reorder.Group`'s `values` are the same `Slide` objects reordered, not copies.

- [ ] **Step 1: Write the failing tests**

```ts
describe('diffReorder', () => {
  const items = ['a', 'b', 'c', 'd']

  it('recovers a forward move', () => {
    expect(diffReorder(items, ['b', 'c', 'a', 'd'])).toEqual({ from: 0, to: 2 })
  })

  it('recovers a backward move', () => {
    expect(diffReorder(items, ['a', 'd', 'b', 'c'])).toEqual({ from: 3, to: 1 })
  })

  it('recovers an adjacent swap either direction', () => {
    expect(diffReorder(items, ['b', 'a', 'c', 'd'])).toEqual({ from: 1, to: 0 })
  })

  it('returns null for no change', () => {
    expect(diffReorder(items, items)).toBeNull()
    expect(diffReorder(items, [...items])).toBeNull()
  })

  it('returns null for mismatched lengths', () => {
    expect(diffReorder(items, ['a', 'b', 'c'])).toBeNull()
  })

  it('returns null for a permutation that is not a single move', () => {
    expect(diffReorder(items, ['d', 'c', 'b', 'a'])).toBeNull()
  })

  it('converges to the right order across a sequence of live drag updates', () => {
    // Simulates Reorder.Group firing onReorder repeatedly during one drag,
    // each call a fresh intermediate array (as Motion's live reordering does).
    let current = items
    for (const next of [
      ['b', 'a', 'c', 'd'],
      ['b', 'c', 'a', 'd'],
      ['b', 'c', 'd', 'a'],
    ]) {
      const move = diffReorder(current, next)
      expect(move).not.toBeNull()
      current = reorder(current, move!.from, move!.to)
    }
    expect(current).toEqual(['b', 'c', 'd', 'a'])
  })

  it('handles empty and single-item arrays without crashing', () => {
    expect(diffReorder([], [])).toBeNull()
    expect(diffReorder(['a'], ['a'])).toBeNull()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/reorder.test.ts`
Expected: FAIL — `diffReorder` is not exported yet.

- [ ] **Step 3: Implement `diffReorder` in `src/lib/reorder.ts`**

Algorithm: if lengths differ, return `null`. Find the leftmost index `l` where `previous[l] !== next[l]` and the rightmost index `r` where `previous[r] !== next[r]` (if none, return `null` — no change). Decide direction by checking which single-element move explains the whole span: if `next[r] === previous[l]`, the move is `{ from: l, to: r }`; else if `previous[r] === next[l]`, the move is `{ from: r, to: l }`; otherwise return `null`. Before returning a non-null result, sanity-check it by actually calling the existing `reorder(previous, from, to)` and comparing (by reference, element-wise) against `next` — if they don't match, return `null` instead. This sanity check is what makes the function safe against anything Motion hands it that isn't a clean single move.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/reorder.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/reorder.ts src/lib/reorder.test.ts
git commit -m "feat: add diffReorder to recover a single move from a reordered array"
```

---

## Task 4: `scrubbingDefault` store flag

**Files:**
- Modify: `src/app/store.ts`
- Modify: `src/app/store.test.ts`
- Modify: `src/features/timeline/Slider.tsx`

**Interfaces:**
- Produces: `ProjectState.scrubbingDefault: boolean` (starts `false`) and `setScrubbingDefault(value: boolean): void`, same ephemeral-UI-state category as the existing `notice` field — not app data, not exported, not involved in duration math.
- Consumed by Task 5's `Clip` width effect to decide `.set()` vs `animate()`.
- `Slider` gains one new optional prop so only the duration slider (not a reused `Slider` for something else, if one ever exists) drives this flag: `onScrubChange?: (scrubbing: boolean) => void`.

- [ ] **Step 1: Write the failing store test**

```ts
it('tracks whether the default-duration slider is being scrubbed', () => {
  expect(useProject.getState().scrubbingDefault).toBe(false)
  useProject.getState().setScrubbingDefault(true)
  expect(useProject.getState().scrubbingDefault).toBe(true)
  useProject.getState().setScrubbingDefault(false)
  expect(useProject.getState().scrubbingDefault).toBe(false)
})
```

Add `scrubbingDefault: false` to the `beforeEach` reset block alongside the other fields it already resets.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/app/store.test.ts`
Expected: FAIL — `setScrubbingDefault` is not a function.

- [ ] **Step 3: Add the flag and action to `ProjectState`/`useProject`**

Add `scrubbingDefault: boolean` to the `ProjectState` interface and `false` to the initial state object, next to `notice`. Add `setScrubbingDefault: (value: boolean) => void` to the interface and `setScrubbingDefault: (scrubbingDefault) => set({ scrubbingDefault })` to the implementation.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/app/store.test.ts`
Expected: PASS

- [ ] **Step 5: Wire `Slider`'s range input to the new prop**

In `src/features/timeline/Slider.tsx`, add `onScrubChange?: (scrubbing: boolean) => void` to `SliderProps`. On the existing `<input className="slider__input" type="range" ...>`, add `onPointerDown={() => onScrubChange?.(true)}` and `onPointerUp={() => onScrubChange?.(false)}` (and `onPointerLeave`/`onBlur` as a safety net for a pointer released outside the element — call `onScrubChange?.(false)` there too, guarded so it only fires once per drag if you track a local `pressed` ref, or simply call it unconditionally since setting `false` when it's already `false` is harmless).

In `src/features/timeline/DurationSlider.tsx`, pass `onScrubChange={setScrubbingDefault}` (reading `setScrubbingDefault` from `useProject`, same pattern as the other actions already destructured there).

- [ ] **Step 6: Verify and commit**

Run: `npm run dev`, drag the "Each image" slider — no visible change yet (nothing reads the flag until Task 5), confirms nothing broke.
Run: `npm run typecheck && npm run lint && npm test`
Expected: all pass.

```bash
git add src/app/store.ts src/app/store.test.ts src/features/timeline/Slider.tsx src/features/timeline/DurationSlider.tsx
git commit -m "feat: track whether the default-duration slider is being scrubbed"
```

---

## Task 5: Clip reorder — migrate to Motion's `Reorder`

**Files:**
- Modify: `src/features/timeline/Track.tsx`
- Modify: `src/features/timeline/Clip.tsx`
- Modify: `src/features/timeline/Track.css`
- Modify: `src/features/timeline/Clip.css`

**Interfaces:**
- Consumes: `diffReorder` (Task 3), `scrubbingDefault` (Task 4), `springs`/`pressTap` (Task 1), `useProject().reorder(from, to)` (unchanged).
- Produces: `Clip`'s props are unchanged (`slide, index, box, selected, onSelect, onRemove, onSetOverride`) — this task only changes `Clip`'s internals and `Track`'s rendering, not the contract between them, so later tasks (6, 11) can keep extending both without renegotiating this interface.

- [ ] **Step 1: Replace dnd-kit with `Reorder.Group` in `Track.tsx`**

Remove the `@dnd-kit/*` imports, `sensors`, `restrictToHorizontal`, and `handleDragEnd`. Import `LazyMotion, domMax, Reorder` from `"motion/react"` and `diffReorder` from `../../lib/reorder.ts`. Replace the `<DndContext>...</DndContext>` block with:

```tsx
<LazyMotion features={domMax}>
  <Reorder.Group
    as="div"
    axis="x"
    className="track__row"
    values={slides}
    onReorder={(next) => {
      const move = diffReorder(slides, next)
      if (move) reorder(move.from, move.to)
    }}
  >
    {slides.map((slide, index) => (
      <Clip
        key={slide.id}
        slide={slide}
        index={index}
        box={boxes[index]!}
        selected={slide.id === selectedId}
        onSelect={() => {
          select(slide.id === selectedId ? null : slide.id)
          seek(boxes[index]!.start)
        }}
        onRemove={() => remove(slide.id)}
        onSetOverride={(seconds) => setOverride(slide.id, seconds)}
      />
    ))}
  </Reorder.Group>
</LazyMotion>
```

Leave the ruler marks, trim handles, and playhead markup exactly where they are in `track__inner` — they stay absolutely positioned and keep reading `boxes`/`timeToX` directly, unaffected by this task (the playhead specifically is refactored in Task 7, not here).

- [ ] **Step 2: Move clip positioning from absolute pixels to flow (`Track.css`)**

Add:

```css
.track__row {
  position: absolute;
  top: var(--clip-top);
  left: 0;
  display: flex;
  align-items: stretch;
  gap: var(--clip-gap);
  height: var(--clip-height);
}
```

This reproduces `layoutClips`'s cumulative width-plus-gap math exactly (`--clip-gap` is already `CLIP_GAP`'s CSS value), so the ruler/ticks/trim-handle/playhead overlay — which still computes its positions from `layoutClips`/`timeToX` — stays aligned with the clips underneath it.

- [ ] **Step 3: Update `.clip` for flow (`Clip.css`)**

Remove `position: absolute` and `top: var(--clip-top)` from `.clip` (the flex row now positions it); keep `height: var(--clip-height)` (or `height: 100%` to fill the row) and the rest unchanged. Add a `data-dragging` tone rule next to the existing `aria-pressed` one:

```css
.clip[data-dragging] .clip__image {
  background: var(--surface-raised);
}
```

- [ ] **Step 4: Rewrite `Clip.tsx` on `Reorder.Item`**

Remove the `@dnd-kit/sortable`/`@dnd-kit/utilities` imports and `useSortable` call. Import `Reorder, m, useDragControls, useMotionValue, animate, useReducedMotion` from `"motion/react"` and `springs, pressTap` from `../../styles/motion.ts`.

```tsx
const dragControls = useDragControls()
const [dragging, setDragging] = useState(false)
const width = useMotionValue(box.width)
const reducedMotion = useReducedMotion()

useEffect(() => {
  if (scrubbingDefault || reducedMotion) width.set(box.width)
  else void animate(width, box.width, springs.smooth)
}, [box.width, scrubbingDefault, reducedMotion, width])
```

(`scrubbingDefault` comes from `useProject((state) => state.scrubbingDefault)`, selected at the top of `Clip` like the other store reads. `useReducedMotion()` is checked here explicitly because this `animate()` call targets a bare `MotionValue` imperatively — unlike a `m` component's declarative `animate`/`whileX` props, which `MotionConfig reducedMotion="user"` already disables automatically, a manual `animate()` call does not get that for free.)

Render:

```tsx
<Reorder.Item
  as="div"
  value={slide}
  dragListener={false}
  dragControls={dragControls}
  style={{ width }}
  whileDrag={{ scale: 1.03 }}
  transition={springs.snappy}
  onDragStart={() => setDragging(true)}
  onDragEnd={() => setDragging(false)}
  className="clip"
  data-dragging={dragging ? '' : undefined}
>
```

(replacing the current plain `<div ref={setNodeRef} className="clip" style={{ left, width, transform, transition }}>`). The `clip__image` div keeps its existing `onClick`/`aria-*`/children, drops the dnd-kit `setActivatorNodeRef`/`{...attributes}`/`{...listeners}` spreads, and gains `onPointerDown={(event) => dragControls.start(event)}`. Its `onKeyDown` becomes:

```tsx
onKeyDown={(event) => {
  if (event.key === 'Enter') {
    event.preventDefault()
    onSelect()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    reorder(index, index - 1)
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    reorder(index, index + 1)
  }
}}
```

(`reorder` read from `useProject` at the top of `Clip`, same as `onSetOverride`'s sibling actions — note this is the store action called directly, independent of `onSelect`/`onRemove`/`onSetOverride`'s existing callback-prop pattern, since the keyboard swap doesn't need to go through `Track`.) The chip button/input and the remove button keep their existing `stopPropagation` guards exactly as they are — those still prevent a pointerdown on the chip (which sits inside `clip__image`) from reaching `clip__image`'s own `onPointerDown` and starting a drag.

- [ ] **Step 5: Verify in the browser**

Run: `npm run dev`. With 5+ clips: drag a clip by its thumbnail and confirm it lifts (scale + raised tone) and the rest slide aside live; drop it and confirm it settles with a slight overshoot, not a hard stop. Click the remove button and the duration chip and confirm neither starts a drag. Tab to a clip and press ArrowLeft/ArrowRight and confirm it swaps one slot immediately (no pick-up step). Drag the "Each image" slider and confirm every clip's width tracks the cursor with no lag; release it and confirm nothing visibly re-animates (it's already at the target). Set one clip's duration via its chip and confirm its width (and its neighbors' positions) animate with a spring, not a jump.

- [ ] **Step 6: Run the full check and commit**

Run: `npm run typecheck && npm run lint && npm test && npm run build`
Expected: all pass.

```bash
git add src/features/timeline/Track.tsx src/features/timeline/Clip.tsx src/features/timeline/Track.css src/features/timeline/Clip.css
git commit -m "feat: migrate clip reorder from dnd-kit to Motion's Reorder"
```

---

## Task 6: Clip enter/exit

**Files:**
- Modify: `src/features/timeline/Track.tsx`
- Modify: `src/features/timeline/Clip.tsx`

**Interfaces:**
- Consumes: `staggerDelay` (Task 1), the `Reorder.Group`/`Clip` structure from Task 5.
- Produces: no prop/signature changes — purely adds enter/exit motion around the existing `slides.map(...)`.

- [ ] **Step 1: Wrap the clip list in `AnimatePresence` (`Track.tsx`)**

Import `AnimatePresence` from `"motion/react"` and wrap the `slides.map(...)` inside `Reorder.Group` with `<AnimatePresence>...</AnimatePresence>` (this is a documented, supported combination with `Reorder.Group` — items that unmount inside it still get their exit animation).

- [ ] **Step 2: Animate grow-in and collapse-out in `Clip.tsx`**

On the same `Reorder.Item`, add:

```tsx
initial={{ opacity: 0 }}
animate={{ opacity: 1, transition: { delay: staggerDelay(index), duration: durations.base } }}
exit={{ width: 0, opacity: 0, transition: { duration: durations.base } }}
```

(`initial`/`animate` handle the opacity entrance; the `width` motion value from Task 5 is already at `box.width` on mount so the clip grows into its slot rather than popping — if a visible grow-in is wanted rather than just a fade, instead animate the `width` motion value itself from `0` to `box.width` on mount via a `useEffect` that runs once, guarded so it doesn't re-fire on every `box.width` change. Use the `useEffect` approach: a `useRef` "already grown in" flag, and on first mount either `width.set(0)` then `animate(width, box.width, springs.smooth)` — or, if `useReducedMotion()` (already read in Task 5) is `true`, skip straight to `width.set(box.width)` with no grow-in, same reasoning as Task 5's reduced-motion check: this is another imperative `animate()` call on a bare `MotionValue`, so it needs its own explicit check.)

- [ ] **Step 3: Verify in the browser**

Run: `npm run dev`. Import 3-4 photos at once and confirm they grow in with a short, visible stagger. Import ~100 (or throttle-test by importing a batch repeatedly) and confirm the total entrance time stays capped (`STAGGER_CAP` = 0.3s), not seconds. Remove a clip and confirm it collapses its width before the row closes the gap, rather than popping out.

- [ ] **Step 4: Run checks and commit**

Run: `npm run typecheck && npm run lint && npm test`

```bash
git add src/features/timeline/Track.tsx src/features/timeline/Clip.tsx
git commit -m "feat: animate clip enter and exit with a capped stagger"
```

---

## Task 7: Playhead driven by a motion value, not React state

**Files:**
- Create: `src/features/timeline/Playhead.tsx`
- Modify: `src/features/timeline/Track.tsx`

**Interfaces:**
- Consumes: `ClipBox`, `timeToX` (`src/lib/track.ts`), `useProject` (`src/app/store.ts`).
- Produces: `Playhead({ boxes, total }: { boxes: ClipBox[]; total: number }): JSX.Element`. `Track` renders it in place of today's inline `<span className="track__playhead">` and, as a result, no longer selects `time` from `useProject` at all.

- [ ] **Step 1: Implement `Playhead.tsx`**

Zustand's vanilla `subscribe` here is the plain `(state, prevState) => void` form (no selector middleware is installed, so none is added — scope stays limited to this component):

```tsx
import { useEffect, useRef } from 'react'
import { m, useMotionValue } from 'motion/react'
import { useProject } from '../../app/store.ts'
import { timeToX, type ClipBox } from '../../lib/track.ts'

export function Playhead({ boxes, total }: { boxes: ClipBox[]; total: number }) {
  const x = useMotionValue(0)
  const boxesRef = useRef(boxes)
  const totalRef = useRef(total)
  boxesRef.current = boxes
  totalRef.current = total

  useEffect(() => {
    x.set(timeToX(boxes, Math.min(useProject.getState().time, total)))
  }, [boxes, total, x])

  useEffect(
    () =>
      useProject.subscribe((state, prevState) => {
        if (state.time === prevState.time) return
        x.set(timeToX(boxesRef.current, Math.min(state.time, totalRef.current)))
      }),
    [x],
  )

  return (
    <m.span className="track__playhead" style={{ left: x }} aria-hidden="true">
      <span className="track__knob" />
    </m.span>
  )
}
```

This is a plain `.set()`, never `animate()`: during playback it's called every rAF tick with a tiny delta, which already reads as smooth motion at 60fps; on a click-to-select (`seek`) it's one call to the new time, which is instant — matching both ticket requirements with the same code path.

- [ ] **Step 2: Wire it into `Track.tsx` and drop the `time` selector**

Remove `const time = useProject((state) => state.time)` and the `playheadX`/`<span className="track__playhead">...</span>` block from `Track.tsx`. In their place, render `<Playhead boxes={boxes} total={total} />` (using the `boxes`/`total` already computed in `Track` for the ruler).

- [ ] **Step 3: Verify in the browser**

Run: `npm run dev`. Play the slideshow and confirm the playhead moves smoothly. Click a clip and confirm the playhead jumps straight to its start, no slide-over. Open React DevTools' profiler (or add a temporary render counter), play the slideshow, and confirm `Track`/`Clip` do not re-render while it plays — only `Player`/`Transport` (which still read `time`) do.

- [ ] **Step 4: Run checks and commit**

Run: `npm run typecheck && npm run lint && npm test`

```bash
git add src/features/timeline/Playhead.tsx src/features/timeline/Track.tsx
git commit -m "feat: drive the playhead from a motion value, not a React re-render"
```

---

## Task 8: Player ratio/fit + empty-state morph, drop overlay fade

**Files:**
- Modify: `src/features/preview/Canvas.tsx`
- Modify: `src/features/preview/Player.tsx`
- Modify: `src/features/import/DropOverlay.tsx`
- Modify: `src/app/App.tsx`

**Interfaces:**
- Produces: `DropOverlay`'s prop changes from `{ active: boolean }` to no props — its parent now controls mounting (so `AnimatePresence` can run its exit animation), rather than `DropOverlay` returning `null` itself.

- [ ] **Step 1: Give `Canvas` its own `domMax` scope**

In `src/features/preview/Canvas.tsx`, import `LazyMotion, domMax` from `"motion/react"` and wrap the existing returned JSX in `<LazyMotion features={domMax}>...</LazyMotion>`. This covers both this task's `Player` layout morph and Task 9's rail `layoutId` ring, since both live inside `Canvas`.

- [ ] **Step 2: Animate the player's size change (`Player.tsx`)**

Import `m` from `"motion/react"` and `springs` from `"../../styles/motion.ts"`. Change the root `<div className="player" ...>` to `<m.div className="player" layout transition={springs.smooth} ...>` (keep every existing prop — `data-has-image`, `style={{ aspectRatio }}` — unchanged). This one `layout` prop covers both the ratio/fit morph and the empty-state-to-populated morph, since `Player.tsx` already renders both states inside the same element.

- [ ] **Step 3: Fade the drop overlay in/out**

In `src/features/import/DropOverlay.tsx`, drop the `active` prop and the `if (!active) return null` guard; the component always renders its content when mounted:

```tsx
import { m } from 'motion/react'
import './DropOverlay.css'
import { durations } from '../../styles/motion.ts'

export function DropOverlay() {
  return (
    <m.div
      className="drop-overlay"
      aria-hidden="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: durations.fast }}
    >
      <p className="drop-overlay__label">Drop to add photos</p>
    </m.div>
  )
}
```

In `src/app/App.tsx`, import `AnimatePresence` and change `<DropOverlay active={dragging} />` to `<AnimatePresence>{dragging ? <DropOverlay /> : null}</AnimatePresence>`.

- [ ] **Step 4: Verify in the browser**

Run: `npm run dev`. With no photos imported, switch ratios in the format rail and confirm the empty player resizes with a spring, not a jump. Import a photo and confirm the player morphs from the empty state into the populated one. Drag a file over the window and confirm the overlay fades in and out rather than popping.

- [ ] **Step 5: Run checks and commit**

Run: `npm run typecheck && npm run lint && npm test`

```bash
git add src/features/preview/Canvas.tsx src/features/preview/Player.tsx src/features/import/DropOverlay.tsx src/app/App.tsx
git commit -m "feat: morph the player between ratios/empty-state and fade the drop overlay"
```

---

## Task 9: Format rail — sliding ring + tooltip

**Files:**
- Modify: `src/features/format/FormatRail.tsx`
- Modify: `src/features/format/FormatRail.css`

**Interfaces:**
- Consumes: the `domMax` scope Task 8 added around `Canvas` (this component renders inside it).

- [ ] **Step 1: Add the two sliding rings**

Ratio and Fill/Fit are independent selections (the rail shows both at once), so each gets its own shared `layoutId` group. Import `m` from `"motion/react"` and `springs` from `"../../styles/motion.ts"`. Inside the ratio tile `button`, before `<RatioIcon .../>`:

```tsx
{value === ratio && <m.span layoutId="ratio-ring" className="rail__ring" transition={springs.smooth} />}
```

Inside the Fill and Fit tile buttons, respectively:

```tsx
{fit === 'fill' && <m.span layoutId="fit-ring" className="rail__ring" transition={springs.smooth} />}
{fit === 'fit' && <m.span layoutId="fit-ring" className="rail__ring" transition={springs.smooth} />}
```

- [ ] **Step 2: Add `.rail__ring` and drop the instant background swap (`FormatRail.css`)**

```css
.rail__ring {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: var(--radius-tile);
  background: var(--surface-raised);
}
```

Give `.rail__tile` `position: relative` and its icon children effectively sit above the ring (SVGs render after it in the DOM, no extra z-index needed as long as the ring is the first child). Remove `background: var(--surface-raised)` from the existing `.rail__tile[aria-checked='true']` rule, keeping only `color: var(--icon-active)` there (an instant, non-Motion color change, same as today).

- [ ] **Step 3: Animate the tooltip**

Replace the plain conditional `{hovered ? <div className="rail__tooltip">...</div> : null}` with:

```tsx
<AnimatePresence>
  {hovered ? (
    <m.div
      className="rail__tooltip"
      role="tooltip"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 4 }}
      transition={{ duration: durations.fast }}
    >
      <span className="rail__tooltip-ratio">{hovered}</span>
      <span className="rail__tooltip-size tabular">{formatFrameSize(hovered)}</span>
    </m.div>
  ) : null}
</AnimatePresence>
```

(import `AnimatePresence` alongside `m`, and `durations` alongside `springs`.)

- [ ] **Step 4: Verify in the browser**

Run: `npm run dev`. Click between ratio tiles and confirm the ring slides and resizes between them rather than jumping. Click between Fill and Fit and confirm their ring slides independently of the ratio ring. Hover a ratio tile and confirm the tooltip fades/rises in, and fades/drops out on leave.

- [ ] **Step 5: Run checks and commit**

Run: `npm run typecheck && npm run lint && npm test`

```bash
git add src/features/format/FormatRail.tsx src/features/format/FormatRail.css
git commit -m "feat: animate the format rail's selection ring and tooltip"
```

---

## Task 10: Slider — thumb scale, value/input crossfade, custom-note animation

**Files:**
- Modify: `src/features/timeline/Slider.tsx`
- Modify: `src/features/timeline/TimelineHeader.tsx`

**Interfaces:**
- No prop changes beyond Task 4's `onScrubChange` already added to `Slider`.

- [ ] **Step 1: Grow the thumb on hover/press**

In `Slider.tsx`, track hover/press locally (`const [active, setActive] = useState(false)`), set it on the slider container's `onMouseEnter`/`onMouseLeave` (hover) and on the range input's existing `onPointerDown`/`onPointerUp` (press — these already exist from Task 4). Change `.slider__thumb`'s element to `m.div` with `animate={{ scale: active ? 1.3 : 1 }} transition={springs.gentle}`.

- [ ] **Step 2: Crossfade value ↔ input**

Wrap the existing `{editing ? <input ... /> : <button ...>{format(value)}</button>}` in `<AnimatePresence mode="wait">`, and give both the `input` and the `button` matching `initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: durations.fast }}` as `m.input`/`m.button`.

- [ ] **Step 3: Animate the custom-note in/out**

In `TimelineHeader.tsx`, wrap `{customCount > 0 ? <div className="tl-custom">...</div> : null}` in `<AnimatePresence>`, converting `.tl-custom` to `m.div` with `initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -4 }} transition={{ duration: durations.base, ease }}`.

- [ ] **Step 4: Verify in the browser**

Run: `npm run dev`. Hover and press the "Each image" slider and confirm the thumb grows slightly, scaling back down on release. Click the value and confirm it crossfades to an editable input, and back on commit. Set one override and confirm the "● 1 custom · Reset" note slides/fades in; clear it and confirm it fades/slides out rather than disappearing instantly.

- [ ] **Step 5: Run checks and commit**

Run: `npm run typecheck && npm run lint && npm test`

```bash
git add src/features/timeline/Slider.tsx src/features/timeline/TimelineHeader.tsx
git commit -m "feat: animate the duration slider's thumb, value swap, and custom note"
```

---

## Task 11: Shared press-scale on pressable elements

**Files:**
- Modify: `src/features/import/AddButton.tsx`
- Modify: `src/features/export/ExportButton.tsx`
- Modify: `src/features/preview/Transport.tsx`
- Modify: `src/features/format/FormatRail.tsx`
- Modify: `src/features/timeline/Clip.tsx`
- Modify: `src/features/timeline/TimelineHeader.tsx`
- Modify: `src/features/preview/Player.tsx`

**Interfaces:**
- Consumes: `pressTap`, `springs.press` (Task 1).

- [ ] **Step 1: Convert each pressable element to `m.button`/`m.div` with `whileTap`**

For every element below, change its tag to the `m.*` equivalent and add `whileTap={pressTap} transition={springs.press}` (import `m`, `pressTap`, `springs` where not already imported):

- `AddButton.tsx`: `.add` button
- `ExportButton.tsx`: `.export` button
- `Transport.tsx`: both `.transport__button`s and `.transport__play`
- `FormatRail.tsx`: all 7 `.rail__tile` buttons
- `Clip.tsx`: `.clip__remove` button, and the `.clip__image` div (which is not a `<button>` but is pressable — this `whileTap` is independent of its existing `whileDrag` from Task 5, both can be set on the same element)
- `TimelineHeader.tsx`: `.tl-custom__reset` button
- `Player.tsx`: `.player__empty-button` button

Hover stays exactly as it is today (plain CSS tone transitions) — this task only touches press.

- [ ] **Step 2: Verify in the browser**

Run: `npm run dev`. Click/tap each of the elements above and confirm a quick, small scale-down-and-back, with no change to hover behavior.

- [ ] **Step 3: Run checks and commit**

Run: `npm run typecheck && npm run lint && npm test`

```bash
git add src/features/import/AddButton.tsx src/features/export/ExportButton.tsx src/features/preview/Transport.tsx src/features/format/FormatRail.tsx src/features/timeline/Clip.tsx src/features/timeline/TimelineHeader.tsx src/features/preview/Player.tsx
git commit -m "feat: add a shared press-scale to every pressable element"
```

---

## Task 12: Export button — smooth progress fill and a "Saved" state

**Files:**
- Modify: `src/features/export/ExportButton.tsx`
- Modify: `src/features/export/ExportButton.css`

**Interfaces:**
- No change to `encodeSlideshow`'s signature or anything in `src/features/export/encoder.ts` — this task only touches the button component, and must not add a Motion import to anything under `src/features/export/` other than `ExportButton.tsx` itself (which already isn't part of the lazy-loaded encoder chunk).

- [ ] **Step 1: Animate the progress fill, respecting reduced motion**

Import `m, useMotionValue, useTransform, animate, useReducedMotion` from `"motion/react"` and `durations, ease` from `"../../styles/motion.ts"`. Add:

```tsx
const progressX = useMotionValue(0)
const reducedMotion = useReducedMotion()

useEffect(() => {
  if (reducedMotion) progressX.set(progress * 100)
  else void animate(progressX, progress * 100, { duration: durations.base, ease })
}, [progress, reducedMotion, progressX])
```

Change `.export__fill`'s element to `m.span` with `style={{ width: progressX }}` expressed as a template (Motion's `MotionValue<number>` needs a transform to `"NN%"` — use `useTransform(progressX, (v) => \`${v}%\`)` and bind that to `style={{ width }}` instead of the raw number). Keep the rest of `.export__fill`'s JSX/attributes as they are.

- [ ] **Step 2: Add a transient "Saved" label state**

Add `const [saved, setSaved] = useState(false)`. In `runExport`, right after the successful `a.click()`/`URL.revokeObjectURL(url)` (before the `finally`), call `setSaved(true)` and `setTimeout(() => setSaved(false), 1200)`. Change the label's conditional from `exporting ? ... : 'Export MP4'` to a three-way `exporting ? ... : saved ? 'Saved' : 'Export MP4'`, and wrap it in `<AnimatePresence mode="wait">` with each label as an `m.span` doing a quick opacity crossfade (`transition={{ duration: durations.fast }}`), keyed by which label it is so `AnimatePresence` treats each as a distinct element.

- [ ] **Step 3: Verify in the browser and with reduced motion**

Run: `npm run dev`. Export a slideshow and confirm the fill animates smoothly rather than jumping per tick, and the label crossfades to "Saved" then back to "Export MP4" after export completes. In Chrome DevTools, emulate `prefers-reduced-motion: reduce` and re-export; confirm the fill jumps directly to each value with no animation (still readable, just instant).

- [ ] **Step 4: Run checks and commit**

Run: `npm run typecheck && npm run lint && npm test && npm run build`
Expected: all pass; confirm via `grep -rl "motion" dist/assets/*.js` cross-referenced against `dist/index.html`'s entry script that Motion's own code is not pulled into whatever chunk `encoder.ts`'s dynamic import produces (it shouldn't be, since `ExportButton.tsx` and `encoder.ts` are different modules and only `ExportButton.tsx` imports Motion).

```bash
git add src/features/export/ExportButton.tsx src/features/export/ExportButton.css
git commit -m "feat: animate the export button's progress fill and add a Saved state"
```

---

## Task 13: Final verification and report

**Files:** none (verification only).

- [ ] **Step 1: Full project check**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: all pass.

- [ ] **Step 2: Bundle-size delta**

Run: `npm run build` and compare the entry chunk's gzip size (and total `dist` JS gzip size) against Task 1 Step 0's baseline. Report both numbers and the delta.

- [ ] **Step 3: Confirm the export path never imports Motion**

Run: `grep -rln "motion/react\|from 'motion'\|from \"motion\"" src/features/export/encoder.ts src/features/export/errors.ts src/lib/exportPlan.ts src/lib/frame.ts src/lib/decodeLimit.ts`
Expected: no output (no matches).
Run: `npm run build` then `grep -rl "CanvasSource\|mediabunny" dist/assets/*.js` and compare against the chunk `dist/index.html`'s entry `<script>` loads — Mediabunny's code (the encoder's dependency) must still only be in its own separately-loaded chunk, same as before this work (re-running the INT-6 check to confirm this plan didn't change it).

- [ ] **Step 4: Export output is unchanged**

With `npm run dev` running, export a slideshow of 5+ mixed-duration photos in Chrome, then:

```bash
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate -show_entries format=duration intercut-*.mp4
```

Expected: `codec_name=h264`, `width`/`height` matching `frameSize(ratio)`, `r_frame_rate=30/1`, `duration` matching the slideshow's `totalDuration` — i.e., unchanged from the INT-6 baseline.

- [ ] **Step 5: 60fps / dropped-frames check with 30+ clips**

Import 30+ photos. Open the browser's performance panel, record while: dragging a clip to reorder it, dragging the duration slider, playing the slideshow, and switching ratios. Report whether any recording shows dropped frames, and where.

- [ ] **Step 6: Reduced-motion sweep**

In Chrome DevTools, emulate `prefers-reduced-motion: reduce`. Re-check every interaction from the ticket (reorder, enter/exit, duration width, ratio/fit morph, rail ring/tooltip, slider, press-scale, export progress/Saved) and confirm each is instant or opacity-only, with no movement.

- [ ] **Step 7: Write the summary**

Report: what was built, the bundle-size delta from Step 2, the dropped-frames finding from Step 5, and any deviation from the design doc encountered during implementation.
