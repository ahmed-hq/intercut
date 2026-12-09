# INT-5: Preview Playback and Transport Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the playhead actually move — a requestAnimationFrame clock advances `time` while `playing`, loops at the end, stays correct through edits, and the transport/track/player all reflect it in sync.

**Architecture:** `store.ts` gains one new action, `advance(deltaSeconds)`, that is the only thing allowed to move `time` forward during playback; every other mutating action that can shrink the timeline clamps `time` to the new total so it can never point past the end or at a removed clip. A `usePlaybackClock` hook (new, `src/features/preview/`) runs a `requestAnimationFrame` loop calling `advance` while `playing` is true, mounted once from `Canvas`. `Track.tsx` gets click-to-seek. `Player.tsx` gets a small counter overlay and eager image decoding.

**Tech Stack:** React 19, Zustand store (`src/app/store.ts`), existing pure helpers in `src/lib/duration.ts` (no new lib module needed — `totalDuration`/`clipIndexAt` already cover what's needed).

**Spec:** INT-5 issue text (pasted in conversation); CLAUDE.md "Duration model", "The track", "Store" sections.

## Global Constraints

- Export/preview is 30 fps; every duration is frame-rounded before display or sums (`roundToFrames` in `src/lib/duration.ts`) — reuse it, never do duration arithmetic inline.
- No borders/shadows/accent color; use tokens in `src/styles/tokens.css`, never a hardcoded hex.
- `src/lib` stays pure and unit-tested; this feature's only pure-logic change is inside `store.ts`'s existing actions, so tests live in `src/app/store.test.ts` (matches the project's existing pattern — no DOM/jsdom in this test setup, `environment: 'node'`).
- Scrubbing by dragging the playhead, a ruler, ambient glow, and audio are explicitly out of scope — don't build them.

## Review Focus

- Playback reaching the end of the slideshow must loop back to 0, not stop or go negative (`advance` wrap-around math with a near-end delta).
- Removing the currently-playing slide, or the last slide, while `playing` must not crash or leave `time` pointing past the (now shorter) total.
- An override that shortens the default-duration clip currently under the playhead must pull `time` back inside the new total, not freeze it past the end.
- Clicking a clip must move the playhead to that clip's exact start (frame-rounded), matching what `Track`'s own `layoutClips`/`timeToX` already compute — no drift between the click target and the rendered playhead position.
- With zero slides, `playing` must never be left `true` (nothing to play, and `advance`/the clock must not divide by a zero-length total).

---

### Task 1: `advance()` action and total-clamped edits in the store

**Files:**
- Modify: `src/app/store.ts`
- Test: `src/app/store.test.ts`

**Interfaces:**
- Produces: `advance: (deltaSeconds: number) => void` on `ProjectState` — moves `time` forward by `deltaSeconds` and wraps modulo the current total duration (via `totalDuration` from `src/lib/duration.ts`); no-ops if there are no slides or total is 0.
- Produces: every action that can shrink the total (`remove`, `setOverride`, `clearOverrides`, `setDefault`) now also clamps `time` into `[0, totalDuration(...)]` after the mutation, and forces `playing: false, time: 0` when `slides` becomes empty.

- [ ] **Step 1: Write failing tests in `src/app/store.test.ts`**

```ts
it('advances the playhead and loops past the end', () => {
  useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')]) // 0.6s each, total 1.2s
  useProject.getState().advance(1.0)
  expect(useProject.getState().time).toBeCloseTo(1.0, 10)
  useProject.getState().advance(0.5) // 1.5 -> wraps past 1.2
  expect(useProject.getState().time).toBeCloseTo(0.3, 10)
})

it('does nothing to time when there are no slides', () => {
  useProject.getState().advance(1)
  expect(useProject.getState().time).toBe(0)
})

it('clamps time and stops playing when the playing slide is removed', () => {
  useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
  useProject.getState().seek(1.1)
  useProject.getState().togglePlay()
  const [, second] = useProject.getState().slides
  useProject.getState().remove(second!.id)
  expect(useProject.getState().time).toBeCloseTo(0.6, 10) // clamped to new 0.6s total
})

it('stops and resets when the last slide is removed', () => {
  useProject.getState().add([fakeFile('a.jpg')])
  useProject.getState().togglePlay()
  const [only] = useProject.getState().slides
  useProject.getState().remove(only!.id)
  expect(useProject.getState().time).toBe(0)
  expect(useProject.getState().playing).toBe(false)
})

it('pulls time back when an override shortens the current clip', () => {
  useProject.getState().add([fakeFile('a.jpg'), fakeFile('b.jpg')])
  useProject.getState().seek(1.1)
  const [first] = useProject.getState().slides
  useProject.getState().setOverride(first!.id, 0.1)
  expect(useProject.getState().time).toBeCloseTo(0.7, 10) // new total 0.1 + 0.6
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- store.test` — expect failures: `advance is not a function`, and the clamp-on-edit tests failing on stale `time`.

- [ ] **Step 3: Implement in `src/app/store.ts`**

Add `advance` to the `ProjectState` interface and the store body:

```ts
advance: (deltaSeconds) => {
  const { slides, defaultDuration } = get()
  const total = totalDuration(slides, defaultDuration)
  if (slides.length === 0 || total <= 0) return
  set((state) => ({ time: ((state.time + deltaSeconds) % total + total) % total }))
},
```

Add a local helper (not exported — internal to `store.ts`) used by `remove`, `setOverride`, `clearOverrides`, `setDefault`:

```ts
function clampTime(time: number, slides: readonly Slide[], defaultDuration: number): number {
  if (slides.length === 0) return 0
  return Math.min(Math.max(0, time), totalDuration(slides, defaultDuration))
}
```

In each of those four actions, after computing the new `slides`/`defaultDuration`, also set `time: clampTime(time, newSlides, newDefaultDuration)` and, only in `remove`, `playing: newSlides.length === 0 ? false : state.playing`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- store.test` — expect all green.

- [ ] **Step 5: Commit**

```bash
git add src/app/store.ts src/app/store.test.ts
git commit -m "feat: add playback advance action with total-clamped edits"
```

---

### Task 2: Playback clock hook, wired into Canvas

**Files:**
- Create: `src/features/preview/usePlaybackClock.ts`
- Modify: `src/features/preview/Canvas.tsx`

**Interfaces:**
- Consumes: `useProject` selectors `playing`, `slides.length`; action `advance(deltaSeconds: number)` from Task 1.
- Produces: `usePlaybackClock(): void` — a hook with no return value, side-effect only. Call it once from `Canvas`.

- [ ] **Step 1: Implement `usePlaybackClock` in `src/features/preview/usePlaybackClock.ts`**

```ts
import { useEffect, useRef } from 'react'
import { useProject } from '../../app/store.ts'

/**
 * Drives the playhead while playing: a requestAnimationFrame loop that
 * converts elapsed wall-clock time into calls to `advance`. `advance`
 * itself owns the looping and empty-timeline guards.
 */
export function usePlaybackClock(): void {
  const playing = useProject((state) => state.playing)
  const hasSlides = useProject((state) => state.slides.length > 0)
  const advance = useProject((state) => state.advance)
  const lastRef = useRef<number | null>(null)

  useEffect(() => {
    if (!playing || !hasSlides) {
      lastRef.current = null
      return
    }
    let frame: number
    const tick = (now: number) => {
      if (lastRef.current !== null) advance((now - lastRef.current) / 1000)
      lastRef.current = now
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, hasSlides, advance])
}
```

No test file: this is a React effect over `requestAnimationFrame`, outside the project's pure-lib test boundary (same reasoning CLAUDE.md gives for keeping `src/lib` as the unit-tested layer).

- [ ] **Step 2: Wire it into `Canvas.tsx`**

Add `usePlaybackClock()` as the first line of the `Canvas` component body (import from `./usePlaybackClock.ts`). No markup changes.

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck` — expect no errors.

- [ ] **Step 4: Commit**

```bash
git add src/features/preview/usePlaybackClock.ts src/features/preview/Canvas.tsx
git commit -m "feat: drive the playhead with a requestAnimationFrame clock"
```

---

### Task 3: Space bar toggles play

**Files:**
- Modify: `src/app/App.tsx`

**Interfaces:**
- Consumes: `useProject` action `togglePlay()`, state `slides.length` (no-op when empty, matching `Transport`'s own `disabled={empty}`).

- [ ] **Step 1: Add a keydown listener in `App.tsx`**

Inside the `App` component, add:

```ts
useEffect(() => {
  function onKeyDown(event: KeyboardEvent) {
    if (event.code !== 'Space') return
    const target = event.target as HTMLElement | null
    if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return
    const { slides, togglePlay } = useProject.getState()
    if (slides.length === 0) return
    event.preventDefault()
    togglePlay()
  }
  window.addEventListener('keydown', onKeyDown)
  return () => window.removeEventListener('keydown', onKeyDown)
}, [])
```

(Read store state via `useProject.getState()` inside the handler rather than subscribing, so the listener doesn't need to be re-attached on every state change.)

- [ ] **Step 2: Typecheck and lint**

Run: `npm run typecheck && npm run lint` — expect no errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/App.tsx
git commit -m "feat: toggle playback with the space bar"
```

---

### Task 4: Click-to-seek on timeline clips

**Files:**
- Modify: `src/features/timeline/Track.tsx`

**Interfaces:**
- Consumes: `useProject` action `seek(seconds: number)`; existing `box.start` from `layoutClips` (already computed in this file).

- [ ] **Step 1: Update the clip button's `onClick` in `Track.tsx`**

```tsx
onClick={() => {
  select(slide.id === selectedId ? null : slide.id)
  seek(box.start)
}}
```

Add `const seek = useProject((state) => state.seek)` alongside the other selectors at the top of `Track`.

- [ ] **Step 2: Typecheck and lint**

Run: `npm run typecheck && npm run lint` — expect no errors.

- [ ] **Step 3: Commit**

```bash
git add src/features/timeline/Track.tsx
git commit -m "feat: clicking a clip seeks the playhead to its start"
```

---

### Task 5: Preload slide images

**Files:**
- Create: `src/features/preview/usePreloadImages.ts`
- Modify: `src/features/preview/Canvas.tsx`

**Interfaces:**
- Consumes: `useProject` selector `slides` (reads `.url` off each).
- Produces: `usePreloadImages(): void` — side-effect hook, call once from `Canvas` alongside `usePlaybackClock()`.

- [ ] **Step 1: Implement `usePreloadImages` in `src/features/preview/usePreloadImages.ts`**

```ts
import { useEffect, useRef } from 'react'
import { useProject } from '../../app/store.ts'

/**
 * Decodes every slide's image as soon as it's added, off the render path,
 * so a hard cut to a clip the player hasn't shown yet doesn't flash.
 */
export function usePreloadImages(): void {
  const urls = useProject((state) => state.slides.map((slide) => slide.url))
  const decoded = useRef(new Set<string>())

  useEffect(() => {
    for (const url of urls) {
      if (decoded.current.has(url)) continue
      decoded.current.add(url)
      const image = new Image()
      image.src = url
      image.decode().catch(() => {})
    }
  }, [urls])
}
```

- [ ] **Step 2: Wire it into `Canvas.tsx`** alongside `usePlaybackClock()`.

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck` — expect no errors.

- [ ] **Step 4: Commit**

```bash
git add src/features/preview/usePreloadImages.ts src/features/preview/Canvas.tsx
git commit -m "feat: preload decoded slide images so cuts don't flash"
```

---

### Task 6: Glass counter overlay on the player

**Files:**
- Modify: `src/features/preview/Player.tsx`
- Modify: `src/features/preview/Player.css`

**Interfaces:**
- Consumes: `index` (already computed in `Player`) and `slides.length`.
- Produces: a `.player__counter` element, "`{index + 1} / {slides.length}`", rendered only when `current` exists.

- [ ] **Step 1: Add the counter markup in `Player.tsx`**

Inside the `current ? (...) : (...)` branch's truthy side, wrap the `<img>` and a new counter in a fragment:

```tsx
current ? (
  <>
    <img ... />
    <span className="player__counter tabular">
      {index + 1} / {slides.length}
    </span>
  </>
) : ( ... )
```

- [ ] **Step 2: Style it in `Player.css`** — no Figma node exists for this overlay (confirmed via `get_metadata` on node `10037:1161`), so this is an original call using the project's existing tokens: translucent dark glass chip, inset top-left, matching the 8px/pill/type conventions already used elsewhere (e.g. `Track.css`'s `clip__duration` chip).

```css
.player__counter {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 4px 8px;
  border-radius: var(--radius-pill);
  background: rgb(0 0 0 / 0.4);
  backdrop-filter: blur(8px);
  color: var(--color-neutral-900);
  font-size: var(--text-size-sm);
  line-height: var(--line-height-sm);
  font-weight: 500;
}
```

Check `tokens.css` for the exact pill-radius and text-size variable names in use elsewhere (e.g. what `Track.css`/`TimelineHeader.css` call them) and match those names rather than guessing; adjust the snippet above if the real names differ. `.player` needs `position: relative` for the overlay to anchor against it — add that if it isn't already implied by the grid layout.

- [ ] **Step 3: Typecheck, lint, and visually check**

Run: `npm run typecheck && npm run lint`. Then run `npm run dev`, add a few images, and look at the player to confirm the counter reads correctly and doesn't clash with the "your photos never leave your device" empty state (it must not render when `current` is undefined).

- [ ] **Step 4: Commit**

```bash
git add src/features/preview/Player.tsx src/features/preview/Player.css
git commit -m "feat: show a slide counter overlay on the player"
```

---

### Task 7: Full verification pass

- [ ] **Step 1:** `npm run lint`
- [ ] **Step 2:** `npm run typecheck`
- [ ] **Step 3:** `npm test`
- [ ] **Step 4:** `npm run build`
- [ ] **Step 5:** `npm run dev`; manually confirm: play loops at the end; a 1.2s override on one clip visibly holds twice as long as the 0.6s default; the track's playhead stays under the player's cut; clicking a clip jumps the playhead there; removing the currently-playing clip doesn't crash or desync; space bar toggles play/pause.
