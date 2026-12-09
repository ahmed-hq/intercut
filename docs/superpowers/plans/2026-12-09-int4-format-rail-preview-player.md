# INT-4 Format Rail & Preview Player Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the pure crop-math module (`src/lib/frame.ts`) that Fill/Fit rely on, make the Player's letterbox bars black per spec, and confirm the already-scaffolded Player + FormatRail match the Figma frame and the issue's "done when" criteria.

**Architecture:** `Player.tsx` and `FormatRail.tsx` already exist from the INT-1 scaffold commit and are visually correct (verified against Figma nodes `10037:1161`, `10037:1162`, `10037:1186` via the Figma MCP) — selected tile uses the raised tone per CLAUDE.md, the tooltip is exactly `"<ratio>" + "<w × h>"` with a 6px gap (no literal "·"), and Fill/Fit already toggle `object-fit` on an `<img>`. The one real gap against the issue is `src/lib/frame.ts`: a canvas-agnostic function returning source/dest rects for cover (Fill) and contain (Fit), kept pure and tested so the export pipeline (a later issue) can call the exact same function. The Player's CSS `object-fit: cover/contain` is the browser-native implementation of that same formula, so it needs no rewrite to canvas drawing — only its background needs to go black behind real photos so Fit's letterbars match "letterbox on #000"; the existing grey placeholder stays for the empty (no slides) state, matching the Figma frame exactly.

**Tech Stack:** TypeScript, Vitest, React (existing stack; no new dependencies).

**Spec:** INT-4 issue text (pasted into conversation); CLAUDE.md (`/Users/ahmed/conductor/workspaces/intercut/montreal/CLAUDE.md`); Figma nodes `10037:1161` (Player), `10037:1162` (Format Rail), `10037:1186` (tooltip) on file `up4JDs91QZc6VTEKGvPmZY`.

## Global Constraints

- Export sizes: short edge 1080 → 9:16 1080×1920, 4:5 1080×1350, 1:1 1080×1080, 4:3 1440×1080, 16:9 1920×1080 (already in `src/lib/ratio.ts`).
- Fill = cover (crop, centered). Fit = contain (letterbox on `#000`, centered).
- No borders, no shadows, no accent color. Selected = raised tone (`--surface-raised`), not a ring (CLAUDE.md overrides the issue text's "Ring selection" line — confirmed against Figma, which already renders the selected rail tile with a filled `#262626` background, no stroke).
- `src/lib` stays pure, no React, unit-tested.
- Out of scope: playback loop, transport, timeline, trim handles, drag-reorder, the encoder.

## Review Focus

- A square image into a non-square ratio, both fits — must not divide by zero or produce a negative crop/letterbox dimension.
- An image whose aspect exactly equals the output aspect (e.g. 4:3 image into the 4:3 ratio) — Fill and Fit should both return the full frame with no crop and no letterbox.
- Extreme aspect mismatch (very wide landscape into 9:16, or very tall portrait into 16:9) — Fill's cropped source rect and Fit's letterboxed dest rect must stay centered and within bounds, not overflow or go negative.
- Fit's dest rect is strictly smaller than or equal to the output on at least one axis (true containment, not accidental cover).
- Fill's source rect is strictly smaller than or equal to the image on at least one axis (true crop, not accidental contain/stretch).

---

### Task 1: `src/lib/frame.ts` crop maths

**Files:**

- Create: `src/lib/frame.ts`
- Create: `src/lib/frame.test.ts`

**Interfaces:**

- Consumes: `Fit` type from `src/lib/ratio.ts` (`'fill' | 'fit'`).
- Produces: `Rect { x: number; y: number; width: number; height: number }` and
  `frameRects(image: { width: number; height: number }, output: { width: number; height: number }, fit: Fit): { source: Rect; dest: Rect }`
  — `source` is the rect to read from the image, `dest` is the rect to draw into, both in the respective element's own pixel space (image space for `source`, output space for `dest`). The export issue will call `frameRects` directly with its 1080-based output sizes and `ctx.drawImage(image, source.x, source.y, source.width, source.height, dest.x, dest.y, dest.width, dest.height)`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest'
import { frameRects } from './frame.ts'
import { RATIOS, frameSize } from './ratio.ts'

const LANDSCAPE = { width: 1600, height: 900 } // 16:9
const PORTRAIT = { width: 900, height: 1600 } // 9:16
const SQUARE = { width: 1000, height: 1000 } // 1:1
const IMAGES = [LANDSCAPE, PORTRAIT, SQUARE]

describe('frameRects fill (cover)', () => {
  it('always fills the whole output, no letterbox', () => {
    for (const ratio of RATIOS) {
      const output = frameSize(ratio)
      for (const image of IMAGES) {
        const { dest } = frameRects(image, output, 'fill')
        expect(dest).toEqual({ x: 0, y: 0, width: output.width, height: output.height })
      }
    }
  })

  it('crops the source to the output aspect, centered, never upscaling past the image', () => {
    for (const ratio of RATIOS) {
      const output = frameSize(ratio)
      for (const image of IMAGES) {
        const { source } = frameRects(image, output, 'fill')
        expect(source.width).toBeLessThanOrEqual(image.width)
        expect(source.height).toBeLessThanOrEqual(image.height)
        expect(source.width / source.height).toBeCloseTo(output.width / output.height, 5)
        expect(source.x).toBeCloseTo((image.width - source.width) / 2, 5)
        expect(source.y).toBeCloseTo((image.height - source.height) / 2, 5)
      }
    }
  })

  it('crops a landscape image into 9:16 by width, keeping full height', () => {
    const output = frameSize('9:16')
    const { source } = frameRects(LANDSCAPE, output, 'fill')
    expect(source.height).toBe(LANDSCAPE.height)
    expect(source.width).toBeLessThan(LANDSCAPE.width)
  })

  it('crops a portrait image into 16:9 by height, keeping full width', () => {
    const output = frameSize('16:9')
    const { source } = frameRects(PORTRAIT, output, 'fill')
    expect(source.width).toBe(PORTRAIT.width)
    expect(source.height).toBeLessThan(PORTRAIT.height)
  })

  it('does not crop when the image aspect already matches the output', () => {
    const { source } = frameRects(LANDSCAPE, frameSize('16:9'), 'fill')
    expect(source).toEqual({ x: 0, y: 0, width: LANDSCAPE.width, height: LANDSCAPE.height })
  })
})

describe('frameRects fit (contain)', () => {
  it('always uses the whole source image, no crop', () => {
    for (const ratio of RATIOS) {
      const output = frameSize(ratio)
      for (const image of IMAGES) {
        const { source } = frameRects(image, output, 'fit')
        expect(source).toEqual({ x: 0, y: 0, width: image.width, height: image.height })
      }
    }
  })

  it('letterboxes the dest to the image aspect, centered, never exceeding the output', () => {
    for (const ratio of RATIOS) {
      const output = frameSize(ratio)
      for (const image of IMAGES) {
        const { dest } = frameRects(image, output, 'fit')
        expect(dest.width).toBeLessThanOrEqual(output.width)
        expect(dest.height).toBeLessThanOrEqual(output.height)
        expect(dest.width / dest.height).toBeCloseTo(image.width / image.height, 5)
        expect(dest.x).toBeCloseTo((output.width - dest.width) / 2, 5)
        expect(dest.y).toBeCloseTo((output.height - dest.height) / 2, 5)
      }
    }
  })

  it('pillarboxes a portrait image into 16:9 (bars left/right)', () => {
    const output = frameSize('16:9')
    const { dest } = frameRects(PORTRAIT, output, 'fit')
    expect(dest.height).toBe(output.height)
    expect(dest.width).toBeLessThan(output.width)
  })

  it('letterboxes a landscape image into 9:16 (bars top/bottom)', () => {
    const output = frameSize('9:16')
    const { dest } = frameRects(LANDSCAPE, output, 'fit')
    expect(dest.width).toBe(output.width)
    expect(dest.height).toBeLessThan(output.height)
  })

  it('fills edge-to-edge when the image aspect already matches the output', () => {
    const { dest } = frameRects(SQUARE, frameSize('1:1'), 'fit')
    expect(dest).toEqual({ x: 0, y: 0, width: frameSize('1:1').width, height: frameSize('1:1').height })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- frame`
Expected: FAIL — `frame.ts` does not exist / `frameRects` is not defined.

- [ ] **Step 3: Implement `frameRects` in `src/lib/frame.ts`**

Signature: `export interface Rect { x: number; y: number; width: number; height: number }` and
`export function frameRects(image: { width: number; height: number }, output: { width: number; height: number }, fit: Fit): { source: Rect; dest: Rect }`.

Approach (the formula CSS `object-fit: cover`/`contain` already implement, made explicit so export can reuse it):
compare `image.width / image.height` against `output.width / output.height`. For `fill`, `dest` is always `{0, 0, output.width, output.height}`; derive `source` by shrinking whichever of the image's width/height overhangs the output aspect, centering the remainder. For `fit`, `source` is always `{0, 0, image.width, image.height}`; derive `dest` by shrinking whichever of the output's width/height the image aspect doesn't fill, centering the remainder inside `output`. One short top-of-file comment is enough — this is reused verbatim by the file-level docstring already present in `ratio.ts`'s style, no need to restate the issue.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- frame`
Expected: PASS, all cases above green.

- [ ] **Step 5: Commit**

```bash
git add src/lib/frame.ts src/lib/frame.test.ts
git commit -m "feat: add frame.ts crop maths for Fill/Fit, shared with the future export path"
```

---

### Task 2: Black letterbox background behind real photos

**Files:**

- Modify: `src/features/preview/Player.tsx`
- Modify: `src/features/preview/Player.css`

**Interfaces:**

- Consumes: `current` (the resolved slide, already computed in `Player.tsx` via `clipIndexAt`); no new props or store fields.
- Produces: no new exports — this only changes which CSS class/background `.player` resolves to.

**Context:** Figma node `10037:1161` renders the Player as an empty `#404040` (`--surface-media`) placeholder rect — the frame never models an actual photo, so it cannot settle this by itself. The issue's prose is explicit ("Fit = contain (letterbox on #000)"), and `Player.css` currently hardcodes `background: var(--surface-media)` for every state, so Fit's letterbox bars currently show grey instead of black once a photo is present. The empty "no slides" placeholder must keep the grey tone (it matches the Figma frame, which has no photo).

- [ ] **Step 1: Add a `data-has-image` (or equivalent) flag so CSS can branch**

In `Player.tsx`, add `data-has-image={current ? '' : undefined}` (or a conditional class, matching the existing `data-custom` pattern already used in `Track.tsx`) to the `.player` div.

- [ ] **Step 2: Update `Player.css`**

Keep `background: var(--surface-media)` as the base (empty-state placeholder), and add `.player[data-has-image] { background: var(--color-black); }` (or the class equivalent) so Fit's letterbox bars render black once a photo is loaded, while Fill is unaffected (no background ever shows through a cover-fit image).

- [ ] **Step 3: Visual check (manual, see Task 3) — no automated test**

`frame.ts` already proves the geometry; this step is a one-line CSS/attribute change with no pure-logic branch worth a unit test. Confirm visually in Task 3 instead.

- [ ] **Step 4: Commit**

```bash
git add src/features/preview/Player.tsx src/features/preview/Player.css
git commit -m "fix: letterbox Fit's bars in black instead of the placeholder grey"
```

---

### Task 3: Visual verification against the issue's "done when" criteria

**Files:** none (manual QA only, using `npm run dev` and the browser)

- [ ] **Step 1: Start the dev server**

Run: `npm run dev`

- [ ] **Step 2: Load a landscape, a portrait and a square photo**

Use the existing drop zone / Add button (`useImport`) to add three images of distinctly different aspect ratios (e.g. a wide landscape, a tall portrait, a square) via `window.__store` or the UI.

- [ ] **Step 3: Cycle every ratio × fit combination**

Click each of the 5 ratio tiles and both Fill/Fit tiles (10 combinations) for each of the three images; confirm Fill crops centered with no gap, Fit letterboxes centered on black, the tooltip reads `"<ratio>" "<w> × <h>"` on hover, the selected tile shows the raised tone (`#262626`) with no ring/border, and the layout (balance spacer, rail position, stage height) never jumps when switching.

- [ ] **Step 4: Screenshot one Fill and one Fit example for the summary**

Save under `.context/` for the final report.

---

### Task 4: Quality gate

- [ ] **Step 1:** `npm run lint`
- [ ] **Step 2:** `npm run typecheck`
- [ ] **Step 3:** `npm test`
- [ ] **Step 4:** `npm run build`

All four must pass before the issue is reported done.
