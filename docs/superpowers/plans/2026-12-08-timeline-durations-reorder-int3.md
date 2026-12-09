# INT-3 Timeline: durations and reorder — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the timeline's remaining controls real: a width floor on short clips, an editable per-clip duration chip, drag-to-reorder (mouse + keyboard), and a reusable, typeable `Slider` powering the widened "Each image" control.

**Architecture:** Two pure, unit-tested changes in `src/lib` (a width floor in `track.ts`, a parser in `duration.ts`) feed two UI changes in `src/features/timeline`: a new reusable `Slider` component, and a new `Clip` component extracted from `Track` so each clip can own one `useSortable` hook call for dnd-kit's drag-and-drop.

**Tech Stack:** React 19 + TypeScript (strict), Zustand, `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities` (new), Vitest (`environment: 'node'`, `src/**/*.test.ts` only — no component tests in this repo; UI logic stays simple enough not to need them).

**Spec:** `docs/superpowers/specs/2026-12-08-int3-timeline-durations-reorder-design.md`

## Global Constraints

- Clip width = duration at 200px/s (`PX_PER_SECOND`, `src/lib/track.ts`), floored at 64px minimum.
- Durations always go through `src/lib/duration.ts` (`resolveDuration`, `roundToFrames`, etc.) — never inline arithmetic.
- Changing the default never touches overrides; `clearOverrides` clears all of them (unchanged, already correct).
- Slider: range 0.1–3s, step 0.1s; label left, value right, value is click-to-type.
- Drag reorder: mouse via dnd-kit pointer sensor, keyboard via dnd-kit keyboard sensor; numbers (badges) renumber after a drop — this falls out of rendering index + 1 from the reordered array, no extra code.
- No upload/network call — all new code is local DOM/React, consistent with the rest of the app.
- Use tokens from `src/styles/tokens.css`, never a hardcoded hex (`CLAUDE.md` visual system).

## Review Focus

- Typing a non-numeric chip value (e.g. `"abc"`) → the override is left unchanged (no crash, no `NaN` written to the store).
- Typing `"default"` (any case, with surrounding whitespace) or leaving the chip input empty → clears the override, same as Reset would for that one clip.
- A clip whose resolved duration is under 0.32s (e.g. a 1-frame override) → its box is exactly 64px wide and does not overlap the next clip's box.
- Dropping a dragged clip back onto its own position (no-op reorder) → the store's slide order and every slide's identity are unchanged (already covered by `reorder.ts`'s existing `from === to` test; confirm the drag `onDragEnd` handler doesn't call `reorder` when the ids are equal).
- The slider's typed-value path rejects out-of-range or non-numeric input without moving the thumb to a broken (NaN/Infinity) position — clamp into `[min, max]` before calling `onChange`.

---

### Task 1: Minimum clip width in `track.ts`

**Files:**
- Modify: `src/lib/track.ts`
- Test: `src/lib/track.test.ts`

**Interfaces:**
- Produces: `MIN_CLIP_WIDTH = 64` (exported constant); `layoutClips` now guarantees every `ClipBox.width >= MIN_CLIP_WIDTH` and that boxes never overlap (`box[i+1].x >= box[i].x + box[i].width + CLIP_GAP`).

- [ ] **Step 1: Write the failing tests**

```ts
describe('layoutClips with a minimum width', () => {
  it('floors a very short clip at 64px', () => {
    const [box] = layoutClips([clip(0.1)], DEFAULT_DURATION) // 0.1s * 200 = 20px
    expect(box!.width).toBe(MIN_CLIP_WIDTH)
  })

  it('advances x by the floored width, so floored clips never overlap', () => {
    const boxes = layoutClips([clip(0.1), clip(0.1)], DEFAULT_DURATION)
    expect(boxes[1]!.x).toBe(boxes[0]!.x + MIN_CLIP_WIDTH + CLIP_GAP)
  })

  it('leaves clips at or above the floor unaffected', () => {
    const [box] = layoutClips([clip(1)], DEFAULT_DURATION)
    expect(box!.width).toBe(PX_PER_SECOND)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/track.test.ts -t "minimum width"`
Expected: FAIL — `MIN_CLIP_WIDTH` is not exported yet.

- [ ] **Step 3: Implement the floor in `layoutClips`**

Export `export const MIN_CLIP_WIDTH = 64`. In `layoutClips`, change `const width = duration * PX_PER_SECOND` to floor it: `const width = Math.max(duration * PX_PER_SECOND, MIN_CLIP_WIDTH)`. Leave everything else (the `x +=`/`start +=` advance, `trackWidth`, `trimPositions`, `timeToX`, `rulerMarks`, `xToTime`) exactly as is — add a one-line comment above `layoutClips` noting that `timeToX`/`rulerMarks` stay on the pure `time × 200 + gaps` formula and so drift from a floored clip's true edges below 0.32s, which is fine today because the ruler is a static placeholder (INT-5 wires it to real time).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/track.test.ts`
Expected: PASS (all tests, including the pre-existing Figma-fixture ones, which stay green since those clips are all ≥120px).

- [ ] **Step 5: Commit**

```bash
git add src/lib/track.ts src/lib/track.test.ts
git commit -m "feat: floor clip width at 64px so short clips stay legible"
```

---

### Task 2: Parse the chip's inline-edit input

**Files:**
- Modify: `src/lib/duration.ts`
- Test: `src/lib/duration.test.ts`

**Interfaces:**
- Produces: `parseOverrideInput(raw: string): number | undefined | false` — `undefined` means "clear the override" (empty string or the word "default", case-insensitive, surrounding whitespace trimmed), a `number` means "set the override to this many seconds" (unrounded — the caller passes it through `setOverride`, which already rounds via `clamp`/`roundToFrames`), and `false` means "invalid input, leave the override as it is."

- [ ] **Step 1: Write the failing tests**

```ts
describe('parseOverrideInput', () => {
  it('clears on an empty string', () => {
    expect(parseOverrideInput('')).toBeUndefined()
    expect(parseOverrideInput('   ')).toBeUndefined()
  })

  it('clears on the word "default", any case or whitespace', () => {
    expect(parseOverrideInput('default')).toBeUndefined()
    expect(parseOverrideInput('  Default ')).toBeUndefined()
    expect(parseOverrideInput('DEFAULT')).toBeUndefined()
  })

  it('parses a plain number as seconds', () => {
    expect(parseOverrideInput('1.5')).toBe(1.5)
    expect(parseOverrideInput('  2 ')).toBe(2)
  })

  it('rejects non-numeric input', () => {
    expect(parseOverrideInput('abc')).toBe(false)
    expect(parseOverrideInput('1.5s')).toBe(false)
  })

  it('rejects negative or non-finite input', () => {
    expect(parseOverrideInput('-1')).toBe(false)
    expect(parseOverrideInput('NaN')).toBe(false)
    expect(parseOverrideInput('Infinity')).toBe(false)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/duration.test.ts -t "parseOverrideInput"`
Expected: FAIL — `parseOverrideInput` is not defined.

- [ ] **Step 3: Implement `parseOverrideInput(raw: string): number | undefined | false` in `src/lib/duration.ts`**

Trim first. Empty string or `"default"` (lowercased) → `undefined`. Otherwise `Number(trimmed)` — reject (`false`) when the trimmed string is empty-after-strip-already-handled, when `Number(...)` is `NaN`, non-finite, or ≤ 0 (reuse the "finite and positive" check already shaped like the one at the top of `roundToFrames`). Otherwise return the parsed number as-is (do not round here — `setOverride` already clamps/rounds).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/duration.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/duration.ts src/lib/duration.test.ts
git commit -m "feat: add parseOverrideInput for the chip's inline edit"
```

---

### Task 3: Reusable, typeable `Slider`; widen the duration range

**Files:**
- Create: `src/features/timeline/Slider.tsx`
- Rename/modify: `src/features/timeline/DurationSlider.css` → `src/features/timeline/Slider.css` (same selectors, no renaming needed — they're already generic: `.slider`, `.slider__fill`, `.slider__thumb`, `.slider__label`, `.slider__value`, `.slider__input`)
- Modify: `src/features/timeline/DurationSlider.tsx` (becomes a thin wrapper)

**Interfaces:**
- Produces: `Slider` component, props `{ label: string; value: number; min: number; max: number; step: number; format: (seconds: number) => string; onChange: (value: number) => void; ariaLabel: string }`. Renders the well/fill/thumb/label from today's `DurationSlider`, plus: clicking the value text swaps it for a focused text `<input>` seeded with `format(value)`; Enter or blur commits — parse with `Number.parseFloat`, and when finite, clamp into `[min, max]` before calling `onChange`; Escape (or an unparseable value) reverts without calling `onChange`.
- Consumes: nothing new from earlier tasks.

- [ ] **Step 1: Create `src/features/timeline/Slider.tsx`**

Move the JSX/geometry math from `DurationSlider.tsx` (the `fraction`/`fill`/`thumbLeft` calculation, `WIDTH = 240`, `THUMB_WIDTH = 4`, `THUMB_INSET = 6` constants, the `.slider__fill`/`.slider__thumb`/`.slider__input` range input) in as-is, driven by the new props instead of the store directly. Add local state `editing: boolean` and `text: string`. Replace the plain `<span className="slider__value">` with: when not editing, a `<button type="button" className="slider__value" onClick={...}>{format(value)}</button>` that seeds `text` to `format(value)` and sets `editing = true`; when editing, an `<input className="slider__value-input" value={text} onChange={...} onBlur={commit} onKeyDown={...}>` (Enter → commit, Escape → `setEditing(false)` without committing), autofocused via a `ref` callback that calls `.focus()` and `.select()`.

- [ ] **Step 2: Move `DurationSlider.css` to `Slider.css`, unchanged, plus the typed-input style**

```css
.slider__value-input {
  position: absolute;
  top: 50%;
  right: 12px;
  translate: 0 -50%;
  width: 40px;
  text-align: right;
  color: var(--text-secondary);
  background: none;
}
```

Import `./Slider.css` from `Slider.tsx` instead of `./DurationSlider.css` from `DurationSlider.tsx`.

- [ ] **Step 3: Rewrite `DurationSlider.tsx` as a thin wrapper**

```tsx
import { Slider } from './Slider.tsx'
import { useProject } from '../../app/store.ts'
import { formatDuration } from '../../lib/duration.ts'

export const SLIDER_MIN = 0.1
export const SLIDER_MAX = 3
export const SLIDER_STEP = 0.1

export function DurationSlider() {
  const defaultDuration = useProject((state) => state.defaultDuration)
  const setDefault = useProject((state) => state.setDefault)
  return (
    <Slider
      label="Each image"
      value={defaultDuration}
      min={SLIDER_MIN}
      max={SLIDER_MAX}
      step={SLIDER_STEP}
      format={formatDuration}
      onChange={setDefault}
      ariaLabel="Seconds each image shows"
    />
  )
}
```

Delete the now-unused `FRAME_DURATION` import and the inline geometry constants from this file (they live in `Slider.tsx` now).

- [ ] **Step 4: Typecheck and lint**

Run: `npm run typecheck && npm run lint`
Expected: both pass (no unused imports, no missing props).

- [ ] **Step 5: Commit**

```bash
git add src/features/timeline/Slider.tsx src/features/timeline/Slider.css src/features/timeline/DurationSlider.tsx
git rm src/features/timeline/DurationSlider.css
git commit -m "feat: extract a reusable, typeable Slider; widen duration range to 0.1-3s"
```

---

### Task 4: Extract `Clip`; make the duration chip editable

**Files:**
- Create: `src/features/timeline/Clip.tsx`
- Create: `src/features/timeline/Clip.css` (moved clip rules out of `Track.css`)
- Modify: `src/features/timeline/Track.tsx` (renders `<Clip>` per slide instead of inline markup)
- Modify: `src/features/timeline/Track.css` (remove the moved `.clip*` rules)

**Interfaces:**
- Consumes: `parseOverrideInput` from `src/lib/duration.ts` (Task 2); `ClipBox` from `src/lib/track.ts`.
- Produces: `Clip` component, props `{ slide: Slide; index: number; box: ClipBox; selected: boolean; onSelect: () => void; onRemove: () => void; onSetOverride: (seconds: number | undefined) => void }`. No `useSortable` yet (Task 5 adds it) — keep this task's diff to the extraction + editable chip.

- [ ] **Step 1: Create `src/features/timeline/Clip.tsx`**

Move the per-slide JSX block out of `Track.tsx`'s `.map` (the `<div className="clip">...</div>`, including `clip__image`, `clip__index`, `clip__remove`) into this new component, wired to the props above instead of reading `index`/`select`/`remove` from a closure. Replace the duration `<span className="clip__duration">` with a button/input pair using local state `editing: boolean` and `text: string`:
  - Not editing: `<button type="button" className="clip__duration" data-custom={...} onClick={(e) => { e.stopPropagation(); setText(formatDuration(box.duration)); setEditing(true) }}>{formatDuration(box.duration)}</button>`
  - Editing: `<input className="clip__duration-input" value={text} onChange={...} onBlur={commit} onKeyDown={...} onClick={(e) => e.stopPropagation()} />`, autofocused the same way as `Slider`'s input.
  - `commit()`: call `parseOverrideInput(text)`; if it's `false`, do nothing (just stop editing); otherwise call `onSetOverride(result)` (where `result` is `undefined` or a `number`). Either way, `setEditing(false)`.
  - Escape key cancels without committing.

- [ ] **Step 2: Move the clip CSS rules to `Clip.css`**

Cut `.clip`, `.clip__image` (and its `[aria-pressed='true']`/`img` rules), `.clip__index`, `.clip__duration` (and its `[data-custom]` rule), `.clip__remove` (and its hover/visibility rules) out of `Track.css` into `Clip.css`, imported from `Clip.tsx`. Add the input variant:

```css
.clip__duration-input {
  position: absolute;
  right: 6px;
  bottom: 6px;
  width: 40px;
  padding: 2px 6px;
  border-radius: var(--radius-chip);
  background: var(--color-neutral-900);
  color: var(--color-black);
  font-size: var(--text-size-sm);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-sm);
  text-align: right;
}
```

(Reuses the inverted, "custom" look regardless of whether the clip currently has an override — editing always implies "about to become custom.")

- [ ] **Step 3: Rewrite `Track.tsx`'s render loop to use `Clip`**

Replace the inline `<div className="clip">` block with:

```tsx
{slides.map((slide, index) => (
  <Clip
    key={slide.id}
    slide={slide}
    index={index}
    box={boxes[index]!}
    selected={slide.id === selectedId}
    onSelect={() => select(slide.id === selectedId ? null : slide.id)}
    onRemove={() => remove(slide.id)}
    onSetOverride={(seconds) => setOverride(slide.id, seconds)}
  />
))}
```

Pull `setOverride` from `useProject` alongside the other actions already destructured there.

- [ ] **Step 4: Typecheck, lint, and run the full test suite**

Run: `npm run typecheck && npm run lint && npm test`
Expected: all pass.

- [ ] **Step 5: Manually verify in the dev server**

Run: `npm run dev`, open the app, add a few images, click a clip's duration chip, type `1.2`, commit, confirm the chip inverts and the clip widens; click it again, type `default`, confirm it reverts to the global default width/style.

- [ ] **Step 6: Commit**

```bash
git add src/features/timeline/Clip.tsx src/features/timeline/Clip.css src/features/timeline/Track.tsx src/features/timeline/Track.css
git commit -m "feat: extract Clip component with an inline-editable duration chip"
```

---

### Task 5: Drag-to-reorder with dnd-kit

**Files:**
- Modify: `package.json` (add `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`)
- Modify: `src/features/timeline/Clip.tsx` (add `useSortable`)
- Modify: `src/features/timeline/Track.tsx` (add `DndContext`/`SortableContext`, `onDragEnd`)

**Interfaces:**
- Consumes: `reorder` action from `useProject` (`src/app/store.ts`, already `reorder: (from: number, to: number) => void`); `Clip` props from Task 4 (extended, not replaced).

- [ ] **Step 1: Add the dependencies**

```bash
npm install @dnd-kit/core@^6.3.1 @dnd-kit/sortable@^10.0.0 @dnd-kit/utilities@^3.2.2
```

- [ ] **Step 2: Wire `useSortable` into `Clip`**

In `Clip.tsx`, call `const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: slide.id })` (import from `@dnd-kit/sortable`). Apply `ref={setNodeRef}` and a `style` merging the existing `left`/`width` with `transform: CSS.Translate.toString(transform)` and `transition` (import `CSS` from `@dnd-kit/utilities`) on the clip's outer `<div className="clip">`. Spread `{...attributes} {...listeners}` on that same outer div (not on the inner buttons), so dragging works from anywhere on the clip except its interactive children.

- [ ] **Step 3: Wire `DndContext`/`SortableContext` into `Track`**

```tsx
const sensors = useSensors(
  useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
)

function handleDragEnd(event: DragEndEvent) {
  const { active, over } = event
  if (!over || active.id === over.id) return
  const from = slides.findIndex((s) => s.id === active.id)
  const to = slides.findIndex((s) => s.id === over.id)
  if (from !== -1 && to !== -1) reorder(from, to)
}
```

Wrap the clip-rendering block in `<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd} modifiers={[restrictToHorizontal]}>` and `<SortableContext items={slides.map((s) => s.id)} strategy={horizontalListSortingStrategy}>`. Define `restrictToHorizontal` locally in `Track.tsx` as a small `Modifier` (from `@dnd-kit/core`): `({ transform }) => ({ ...transform, y: 0 })`. Pull `reorder` from `useProject` alongside the other actions already destructured there.

- [ ] **Step 4: Typecheck, lint, and run the full test suite**

Run: `npm run typecheck && npm run lint && npm test`
Expected: all pass.

- [ ] **Step 5: Manually verify in the dev server**

Run: `npm run dev`. Mouse: drag a clip to a new position, confirm the badges renumber and the order persists. Keyboard: tab to a clip, press Space to pick it up, Arrow keys to move it, Space to drop; confirm the same renumbering. Confirm clicking the chip, the select area, or the remove button still works without starting a drag.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/features/timeline/Clip.tsx src/features/timeline/Track.tsx
git commit -m "feat: drag-to-reorder clips with dnd-kit (mouse and keyboard)"
```

---

### Task 6: Full verification pass

**Files:** none (verification only)

- [ ] **Step 1: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: all pass, `dist/` builds cleanly.

- [ ] **Step 2: Re-read `CLAUDE.md`'s "Done when" checklist for this issue and confirm each line against the running app**

Widths follow durations and an override updates width/chip style immediately; reorder works with mouse and keyboard; Reset and the custom count behave as documented; build/lint/typecheck/test all pass (Step 1 covers the last one).

- [ ] **Step 3: Commit if Step 1 required any fixes**

```bash
git add -A
git commit -m "fix: address build/lint/typecheck/test fallout from INT-3"
```
