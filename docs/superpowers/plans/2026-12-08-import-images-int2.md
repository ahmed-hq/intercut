# INT-2 Import Images — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the gaps between the INT-1 import scaffold and the INT-2 issue — drop-anywhere with a full-page overlay, decode-based HEIC acceptance with a skip count, non-stalling thumbnails, a remove control per clip, and an empty state that lives in the preview area.

**Architecture:** Three new browser-API-but-React-free helpers in `src/lib` (`classifyFiles`, `thumbnail`, `importFiles`) sit between the file APIs and the store. `store.ts` gains a `thumb` field on `Slide` (populated asynchronously, never blocking `add`) and a small self-clearing `notice`/`notify` pair. A single window-level drag hook replaces the per-component drop handlers. The empty state moves from `Track` to `Player`.

**Tech Stack:** React 19 + TypeScript (strict), Zustand, Vitest (`environment: 'node'`, no jsdom) — new async browser-API code must be testable by stubbing globals (`createImageBitmap`, `OffscreenCanvas`, `URL`), the same way `store.test.ts` stubs `URL`.

**Spec:** `docs/superpowers/specs/2026-12-08-int2-import-images-design.md`

## Global Constraints

- Accept `image/jpeg`, `image/png`, `image/webp` unconditionally; accept `image/heic`/`image/heif` only if `createImageBitmap` succeeds on the file; skip everything else.
- Skipped files are reported briefly (e.g. "2 files skipped"), not silently dropped.
- Every accepted file becomes a slide with an object URL (`url`); that URL (and any thumbnail URL) is revoked when the slide is removed.
- Thumbnails must be generated small (downscaled) — the track must never decode a full-size image just to show a clip.
- The empty state ("Drop photos to start") lives in the preview area (`Player`), not the track.
- No upload, network call, or backend — everything stays on-device.
- `store.add(files)` and `store.remove(id)` keep their existing signatures (`CLAUDE.md` Store section; additive changes only).

## Review Focus

- A mixed batch (valid JPEGs + garbage files) → exactly the valid ones become slides, in original drop order, and the skip count matches the garbage count exactly.
- A batch that is entirely unsupported files → zero slides added, one correct skip message, no hang and no thrown error.
- A `.heic` file that fails to decode (simulated via a failing `createImageBitmap` stub) → counted as skipped, not added as a slide, even though its MIME type is in the "maybe" set.
- Removing a slide while its thumbnail job is still in flight → when the job resolves after removal, the thumbnail's object URL is revoked and not written into state (no leak, no resurrecting a removed slide).
- Dragging something that is not a file (e.g. a text selection) over the window → the overlay never activates and no import is attempted, because `dataTransfer.types` doesn't include `"Files"`.

---

### Task 1: `classifyFiles` — decode-based acceptance

**Files:**
- Create: `src/lib/classifyFiles.ts`
- Test: `src/lib/classifyFiles.test.ts`

**Interfaces:**
- Produces: `interface ClassifyResult { readonly accepted: File[]; readonly skippedCount: number }` and `function classifyFiles(files: readonly File[]): Promise<ClassifyResult>`. Later tasks (`importFiles`) call this directly.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it, vi, afterEach } from 'vitest'
import { classifyFiles } from './classifyFiles.ts'

const fakeFile = (name: string, type: string) => ({ name, type }) as unknown as File

afterEach(() => vi.unstubAllGlobals())

describe('classifyFiles', () => {
  it('accepts jpeg, png and webp without decoding', async () => {
    const files = [fakeFile('a.jpg', 'image/jpeg'), fakeFile('b.png', 'image/png'), fakeFile('c.webp', 'image/webp')]
    const result = await classifyFiles(files)
    expect(result.accepted).toEqual(files)
    expect(result.skippedCount).toBe(0)
  })

  it('accepts heic only when createImageBitmap succeeds, and preserves drop order', async () => {
    vi.stubGlobal('createImageBitmap', (file: { name: string }) =>
      file.name === 'good.heic'
        ? Promise.resolve({ close: () => {} })
        : Promise.reject(new Error('cannot decode')),
    )
    const files = [
      fakeFile('a.jpg', 'image/jpeg'),
      fakeFile('good.heic', 'image/heic'),
      fakeFile('bad.heic', 'image/heic'),
      fakeFile('b.png', 'image/png'),
    ]
    const result = await classifyFiles(files)
    expect(result.accepted.map((f) => f.name)).toEqual(['a.jpg', 'good.heic', 'b.png'])
    expect(result.skippedCount).toBe(1)
  })

  it('skips anything outside the accepted/decode-checked sets', async () => {
    const files = [fakeFile('a.gif', 'image/gif'), fakeFile('a.pdf', 'application/pdf')]
    const result = await classifyFiles(files)
    expect(result.accepted).toEqual([])
    expect(result.skippedCount).toBe(2)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/classifyFiles.test.ts`
Expected: FAIL — `classifyFiles.ts` does not exist yet.

- [ ] **Step 3: Implement `classifyFiles` in `src/lib/classifyFiles.ts`**

Two sets of MIME types: `ALWAYS_ACCEPTED` (`image/jpeg`, `image/png`, `image/webp`) returned immediately; `DECODE_CHECKED` (`image/heic`, `image/heif`) resolved via a `try`/`await createImageBitmap(file)`/`catch` (closing the bitmap on success, returning `null` on failure); anything else resolves to `null` immediately. Map all `files` through this classifier with `Promise.all` (order-preserving), then `filter` out the `null`s for `accepted` and compute `skippedCount` as `files.length - accepted.length`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/classifyFiles.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/classifyFiles.ts src/lib/classifyFiles.test.ts
git commit -m "feat: add decode-based file acceptance for import"
```

---

### Task 2: `generateThumbnail` — small, non-blocking thumbnails

**Files:**
- Create: `src/lib/thumbnail.ts`
- Test: `src/lib/thumbnail.test.ts`

**Interfaces:**
- Produces: `const THUMB_MAX_EDGE = 160` and `function generateThumbnail(file: File): Promise<string | undefined>`. Task 4 (`store.ts`) calls this from `add()`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it, vi, afterEach } from 'vitest'
import { generateThumbnail, THUMB_MAX_EDGE } from './thumbnail.ts'

afterEach(() => vi.unstubAllGlobals())

describe('generateThumbnail', () => {
  it('downscales to the max edge and returns an object URL', async () => {
    let closed = false
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 4000, height: 3000, close: () => { closed = true } }),
    )
    let drawnWidth = 0
    let drawnHeight = 0
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        width: number
        height: number
        constructor(w: number, h: number) {
          this.width = w
          this.height = h
        }
        getContext() {
          return { drawImage: (_: unknown, __: number, ___: number, w: number, h: number) => {
            drawnWidth = w
            drawnHeight = h
          } }
        }
        convertToBlob() {
          return Promise.resolve(new Blob())
        }
      },
    )
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:thumb-1' })

    const result = await generateThumbnail({} as File)

    expect(result).toBe('blob:thumb-1')
    expect(Math.max(drawnWidth, drawnHeight)).toBe(THUMB_MAX_EDGE)
    expect(closed).toBe(true)
  })

  it('resolves to undefined if decoding fails, instead of throwing', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('corrupt')))
    await expect(generateThumbnail({} as File)).resolves.toBeUndefined()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/thumbnail.test.ts`
Expected: FAIL — `thumbnail.ts` does not exist yet.

- [ ] **Step 3: Implement `generateThumbnail` in `src/lib/thumbnail.ts`**

Wrap the whole body in `try`/`catch` returning `undefined` on any error (including a missing `createImageBitmap`/`OffscreenCanvas` global, which throws a catchable `ReferenceError`). On success: `await createImageBitmap(file)`, compute `scale = Math.min(1, THUMB_MAX_EDGE / Math.max(bitmap.width, bitmap.height))`, round `width`/`height`, draw into `new OffscreenCanvas(width, height)` via its 2D context's `drawImage`, `await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 })`, return `URL.createObjectURL(blob)`. Call `bitmap.close()` in a `finally` once decoded.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/thumbnail.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/thumbnail.ts src/lib/thumbnail.test.ts
git commit -m "feat: add downscaled thumbnail generation for clips"
```

---

### Task 3: `importFiles` — orchestrate classify + add + notify

**Files:**
- Create: `src/lib/importFiles.ts`
- Test: `src/lib/importFiles.test.ts`

**Interfaces:**
- Consumes: `classifyFiles` from Task 1 (`src/lib/classifyFiles.ts`).
- Produces: `function importFiles(files: readonly File[], add: (files: readonly File[]) => void, notify: (message: string) => void): Promise<void>`. Tasks 5 and 6 (`useImport`, `useGlobalDrop`) call this with the store's `add`/`notify` actions.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it, vi } from 'vitest'
import { importFiles } from './importFiles.ts'

const fakeFile = (name: string) => ({ name, type: 'image/jpeg' }) as unknown as File

describe('importFiles', () => {
  it('adds accepted files in order and does not notify when nothing was skipped', async () => {
    const add = vi.fn()
    const notify = vi.fn()
    const files = [fakeFile('a.jpg'), fakeFile('b.jpg')]
    await importFiles(files, add, notify)
    expect(add).toHaveBeenCalledWith(files)
    expect(notify).not.toHaveBeenCalled()
  })

  it('notifies with a skip count and still adds the accepted ones', async () => {
    const add = vi.fn()
    const notify = vi.fn()
    const good = fakeFile('a.jpg')
    const bad = { name: 'a.pdf', type: 'application/pdf' } as unknown as File
    await importFiles([good, bad], add, notify)
    expect(add).toHaveBeenCalledWith([good])
    expect(notify).toHaveBeenCalledWith('1 file skipped')
  })

  it('pluralizes the skip message and skips the add call when nothing is accepted', async () => {
    const add = vi.fn()
    const notify = vi.fn()
    const bad = { name: 'a.pdf', type: 'application/pdf' } as unknown as File
    await importFiles([bad, bad], add, notify)
    expect(add).not.toHaveBeenCalled()
    expect(notify).toHaveBeenCalledWith('2 files skipped')
  })

  it('does nothing for an empty file list', async () => {
    const add = vi.fn()
    const notify = vi.fn()
    await importFiles([], add, notify)
    expect(add).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/importFiles.test.ts`
Expected: FAIL — `importFiles.ts` does not exist yet.

- [ ] **Step 3: Implement `importFiles` in `src/lib/importFiles.ts`**

Return early (no calls at all) when `files.length === 0`. Otherwise `await classifyFiles(files)`; call `add(accepted)` only when `accepted.length > 0`; call `notify(...)` only when `skippedCount > 0`, with the message `` `${count} file${count === 1 ? '' : 's'} skipped` ``.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/importFiles.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/importFiles.ts src/lib/importFiles.test.ts
git commit -m "feat: orchestrate classify, add and skip-notify for imports"
```

---

### Task 4: Store — thumbnails, revoke-on-remove, and a self-clearing notice

**Files:**
- Modify: `src/app/store.ts`
- Modify: `src/app/store.test.ts`
- Modify: `src/features/timeline/TimelineHeader.tsx`
- Modify: `src/features/timeline/TimelineHeader.css`

**Interfaces:**
- Consumes: `generateThumbnail` from Task 2 (`src/lib/thumbnail.ts`).
- Produces: `Slide.thumb?: string | undefined`; `ProjectState.notice: string | null`; `ProjectState.notify: (message: string) => void`. Task 9 (`Track.tsx`) reads `slide.thumb`; Tasks 5/6 (`useImport`, `useGlobalDrop`) call `notify`.

- [ ] **Step 1: Write the failing tests**

Add to `src/app/store.test.ts` (inside the existing `describe` block):

```ts
it('adds a slide with no thumbnail yet', () => {
  useProject.getState().add([fakeFile('a.jpg')])
  expect(useProject.getState().slides[0]!.thumb).toBeUndefined()
})

it('revokes a thumbnail url on remove, if one was set', () => {
  useProject.getState().add([fakeFile('a.jpg')])
  const [slide] = useProject.getState().slides
  useProject.setState({
    slides: useProject.getState().slides.map((s) => (s.id === slide!.id ? { ...s, thumb: 'blob:thumb-1' } : s)),
  })
  useProject.getState().remove(slide!.id)
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:thumb-1')
})

it('revokes an in-flight thumbnail instead of resurrecting a slide removed before it resolved', async () => {
  let resolveBitmap!: (bitmap: { width: number; height: number; close: () => void }) => void
  vi.stubGlobal('createImageBitmap', () => new Promise((resolve) => { resolveBitmap = resolve }))
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      constructor(
        public width: number,
        public height: number,
      ) {}
      getContext() {
        return { drawImage: () => {} }
      }
      convertToBlob() {
        return Promise.resolve(new Blob())
      }
    },
  )
  vi.stubGlobal('URL', {
    createObjectURL: (input: unknown) => (input instanceof Blob ? 'blob:thumb-pending' : `blob:${(input as File).name}`),
    revokeObjectURL,
  })

  useProject.getState().add([fakeFile('a.jpg')])
  const [slide] = useProject.getState().slides
  useProject.getState().remove(slide!.id)

  resolveBitmap({ width: 100, height: 100, close: () => {} })

  await vi.waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:thumb-pending'))
  expect(useProject.getState().slides).toEqual([])
})

it('notify sets the notice and clears it after a delay', () => {
  vi.useFakeTimers()
  useProject.getState().notify('2 files skipped')
  expect(useProject.getState().notice).toBe('2 files skipped')
  vi.advanceTimersByTime(4000)
  expect(useProject.getState().notice).toBeNull()
  vi.useRealTimers()
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/app/store.test.ts`
Expected: FAIL — `thumb`/`notice`/`notify` don't exist yet.

- [ ] **Step 3: Implement the store changes in `src/app/store.ts`**

Add `import { generateThumbnail } from '../lib/thumbnail.ts'`. Add `readonly thumb?: string | undefined` to `Slide`. Add `notice: string | null` and `notify: (message: string) => void` to `ProjectState`.

In `add`: after appending the new slides (unchanged `url` creation), loop over the newly created slides and, per slide, `void generateThumbnail(slide.file).then((thumb) => { ... })`. Inside the callback: if `thumb === undefined`, return. Otherwise check `get().slides.some((s) => s.id === slide.id)`; if the slide is gone, `URL.revokeObjectURL(thumb)` and return; otherwise `set((state) => ({ slides: state.slides.map((s) => (s.id === slide.id ? { ...s, thumb } : s)) }))`.

In `remove`: when the found slide has a `thumb`, also call `URL.revokeObjectURL(slide.thumb)`.

Implement `notify: (message) => { set({ notice: message }); setTimeout(() => { if (get().notice === message) set({ notice: null }) }, 4000) }`, with `notice: null` in the initial state.

- [ ] **Step 4: Render the notice in the timeline header**

In `TimelineHeader.tsx`, read `const notice = useProject((state) => state.notice)` and render `{notice ? <span className="tl-header__notice">{notice}</span> : null}` inside `.tl-header__timing`, before `<DurationSlider />`. In `TimelineHeader.css`, add:

```css
.tl-header__notice {
  color: var(--text-muted);
  font-size: var(--text-size-sm);
  line-height: var(--line-height-sm);
  white-space: nowrap;
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/app/store.test.ts`
Expected: PASS (all tests, including the 4 new ones)

- [ ] **Step 6: Commit**

```bash
git add src/app/store.ts src/app/store.test.ts src/features/timeline/TimelineHeader.tsx src/features/timeline/TimelineHeader.css
git commit -m "feat: thumbnail lifecycle and a self-clearing import notice"
```

---

### Task 5: `useImport` — file-picker only

**Files:**
- Modify: `src/features/import/useImport.ts`

**Interfaces:**
- Consumes: `importFiles` from Task 3 (`src/lib/importFiles.ts`); `useProject` actions `add`, `notify` from Task 4.
- Produces: `useImport(): { inputRef: RefObject<HTMLInputElement>; openPicker: () => void; onInputChange: (event: React.ChangeEvent<HTMLInputElement>) => void }` and `export const ACCEPTED_TYPES`. Tasks 7 (`Player`) and the existing `AddButton.tsx` (unchanged) consume this.

- [ ] **Step 1: Implement the simplified hook**

Replace the body of `src/features/import/useImport.ts`: drop `imagesOnly`, `onDrop`, `onDragOver` entirely (drag/drop moves to Task 6). Set `ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,image/heic,image/heif'`. `onInputChange` reads `Array.from(event.target.files ?? [])`, resets `event.target.value = ''`, and calls `void importFiles(files, add, notify)` using `add`/`notify` pulled from `useProject`.

- [ ] **Step 2: Typecheck and run the full test suite**

Run: `npx tsc --noEmit && npx vitest run`
Expected: PASS — no behavior this hook owns is covered by its own test file (none existed before), but nothing else regresses.

- [ ] **Step 3: Commit**

```bash
git add src/features/import/useImport.ts
git commit -m "refactor: useImport only drives the file picker now"
```

---

### Task 6: `useGlobalDrop` + `DropOverlay` — drop anywhere on the page

**Files:**
- Create: `src/features/import/useGlobalDrop.ts`
- Create: `src/features/import/DropOverlay.tsx`
- Create: `src/features/import/DropOverlay.css`
- Modify: `src/app/App.tsx`

**Interfaces:**
- Consumes: `importFiles` from Task 3; `useProject` actions `add`, `notify` from Task 4.
- Produces: `function useGlobalDrop(): boolean` and `function DropOverlay({ active }: { active: boolean })`. `App.tsx` wires them together.

- [ ] **Step 1: Implement `useGlobalDrop` in `src/features/import/useGlobalDrop.ts`**

A `hasFiles(event: DragEvent)` helper returns `Array.from(event.dataTransfer?.types ?? []).includes('Files')`. In a `useEffect`, attach `window` listeners for `dragenter` (if `hasFiles`, `preventDefault`, increment a local `depth` counter, `setActive(true)`), `dragover` (if `hasFiles`, `preventDefault`, so the drop is allowed), `dragleave` (if `hasFiles`, decrement `depth`, and `setActive(false)` once it reaches 0), and `drop` (if `hasFiles`, `preventDefault`, reset `depth` to 0, `setActive(false)`, then `void importFiles(Array.from(event.dataTransfer?.files ?? []), add, notify)`). Clean up all four listeners on unmount. Return the `active` state.

- [ ] **Step 2: Implement `DropOverlay` in `src/features/import/DropOverlay.tsx` + `.css`**

`DropOverlay({ active }: { active: boolean })` returns `null` when `!active`; otherwise a `position: fixed; inset: 0` div (`aria-hidden="true"`, `pointer-events: none`, a z-index above the rest of the shell) with a centered `<p>Drop to add photos</p>`, styled quietly: `background: rgb(0 0 0 / 0.72)`, text in `var(--text-secondary)` at `var(--text-size-md)`/`var(--line-height-md)`.

- [ ] **Step 3: Wire it into `src/app/App.tsx`**

`const dragging = useGlobalDrop()` at the top of `App`; render `<DropOverlay active={dragging} />` as the last child, after `<main>`.

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/import/useGlobalDrop.ts src/features/import/DropOverlay.tsx src/features/import/DropOverlay.css src/app/App.tsx
git commit -m "feat: drop images anywhere on the page with a full-page overlay"
```

---

### Task 7: Empty state moves into the preview area

**Files:**
- Modify: `src/features/preview/Player.tsx`
- Modify: `src/features/preview/Player.css`

**Interfaces:**
- Consumes: `useImport` from Task 5 (`inputRef`, `openPicker`, `onInputChange`, `ACCEPTED_TYPES`); `Plus` from `src/app/icons.tsx`.

- [ ] **Step 1: Implement the empty state in `Player.tsx`**

Call `const { inputRef, openPicker, onInputChange } = useImport()`. Branch explicitly on `slides.length === 0` (not just `!current`) to render, in place of the old `<p className="player__promise">`, a `<div className="player__empty">` containing a `<button type="button" className="player__empty-button" onClick={openPicker}>` with a `<Plus size={14} />` and `<span>Drop photos to start</span>`, plus a sibling hidden `<input ref={inputRef} type="file" accept={ACCEPTED_TYPES} multiple hidden onChange={onInputChange} />`.

- [ ] **Step 2: Replace the CSS in `Player.css`**

Remove `.player__promise`. Add `.player__empty` (`display: grid; place-items: center; height: 100%; width: 100%;`) and `.player__empty-button` (`display: flex; gap: 8px; align-items: center; color: var(--text-muted); font-size: var(--text-size-sm); line-height: var(--line-height-sm); transition: color var(--duration-fast) var(--ease-out);` with a `:hover` that switches to `var(--text-secondary)`) — matching the tone and shape the old `Dropzone`'s button used.

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/features/preview/Player.tsx src/features/preview/Player.css
git commit -m "feat: move the empty-project drop target into the preview area"
```

---

### Task 8: Track — remove button, placeholder thumbnails, no more in-track dropzone

**Files:**
- Modify: `src/features/timeline/Track.tsx`
- Modify: `src/features/timeline/Track.css`
- Modify: `src/app/icons.tsx`
- Delete: `src/features/import/Dropzone.tsx`
- Delete: `src/features/import/Dropzone.css`

**Interfaces:**
- Consumes: `Close` icon (new export from `src/app/icons.tsx`, re-exported from `@neaticons/react` alongside the existing `Download`, `Next`, `Plus`, `Previous`); `useProject` action `remove`.

- [ ] **Step 1: Export `Close` from `src/app/icons.tsx`**

Add `Close` to the existing `export { Download, Next, Plus, Previous } from '@neaticons/react'` line.

- [ ] **Step 2: Rewrite the empty branch and clip markup in `Track.tsx`**

Delete the `Dropzone` import. When `slides.length === 0`, `return <div className="track" />` instead of `<Dropzone />`. For each slide, replace the single `<button className="clip">` with a non-interactive `<div className="clip">` wrapping two buttons: `<button type="button" className="clip__image" aria-label={...} aria-pressed={...} onClick={() => select(...)}>` (same `aria-label`/`aria-pressed`/`onClick` as before) containing `{slide.thumb ? <img src={slide.thumb} alt="" /> : null}` plus the existing `clip__index` and `clip__duration` spans; and a sibling `<button type="button" className="clip__remove" aria-label={\`Remove slide ${index + 1}\`} onClick={() => remove(slide.id)}><Close size={12} /></button>`. Pull `remove` from `useProject`.

- [ ] **Step 3: Update `Track.css`**

Move the `[aria-pressed='true'] { background: var(--surface-raised); }` rule from `.clip` to `.clip__image` (it's now the button carrying that attribute). Remove `text-align: left` from `.clip` (no longer a button). Add `.clip__remove`: absolutely positioned top-right (mirroring `.clip__index`'s top-left placement), small (e.g. `width/height: 20px`, `border-radius: var(--radius-pill)`), icon colored `var(--icon-idle)` with `var(--icon-active)` on hover, a translucent dark backdrop for legibility over bright photos (e.g. `background: rgb(0 0 0 / 0.55)`), `opacity: 0` by default with a transition, made visible via `.clip:hover .clip__remove, .clip:has(.clip__image[aria-pressed='true']) .clip__remove { opacity: 1; }`.

- [ ] **Step 4: Delete the old dropzone**

Delete `src/features/import/Dropzone.tsx` and `src/features/import/Dropzone.css`.

- [ ] **Step 5: Typecheck and lint**

Run: `npx tsc --noEmit && npx eslint .`
Expected: PASS — no remaining references to `Dropzone`.

- [ ] **Step 6: Commit**

```bash
git add -A src/features/timeline/Track.tsx src/features/timeline/Track.css src/app/icons.tsx
git rm src/features/import/Dropzone.tsx src/features/import/Dropzone.css
git commit -m "feat: add a remove control to clips; empty track has no dropzone"
```

---

### Task 9: Full verification

**Files:** none (verification only)

- [ ] **Step 1: Run the full test suite**

Run: `npm test`
Expected: PASS, every test file including the new ones from Tasks 1–4.

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS

- [ ] **Step 3: Lint**

Run: `npm run lint`
Expected: PASS

- [ ] **Step 4: Build**

Run: `npm run build`
Expected: PASS

- [ ] **Step 5: Manual smoke check with the dev server**

Run `npm run dev`, open the app, and verify: dropping files anywhere on the page shows the overlay and adds clips; the preview area shows "Drop photos to start" when empty and a clickable picker; adding a mix of images and non-images shows a brief skip message and the right clips; each clip shows a thumbnail once it loads and a remove button that deletes it. No console errors.
