# INT-2 · Import images — design

## Intent

Closes the gaps between the INT-1 scaffold and the INT-2 issue: the user can
get photos into the app from anywhere on the page, unsupported files are
skipped with a brief message, clips can be removed, and the preview area
carries the empty state — all without stalling on large batches.

## Goals

- Drop images anywhere on the page, with a quiet full-page overlay while
  dragging.
- Accept JPEG, PNG, WebP unconditionally; accept HEIC only if the browser
  can actually decode it; skip anything else and say so briefly.
- Small, downscaled thumbnails for clips, so 100 photos don't stall the
  page — never decode a full-res image just to show an 80px clip.
- A remove control on each clip.
- The empty state ("Drop photos to start") lives in the preview area, not
  the track.

## Non-goals / anti-goals

- Reorder, durations, preview playback, export (unchanged, out of scope).
- No upload, network call, or backend — files stay on-device (core
  promise, CLAUDE.md).

## Constraints

- Store's documented shape may grow additively but its existing contracts
  (`add(files)`, `remove(id)`, ...) keep their signatures.
- `src/lib` stays React-free; browser-API-only utilities (decode checks,
  thumbnailing) belong there, same precedent as `id.ts`'s use of
  `crypto.randomUUID`.
- Vitest runs with `environment: 'node'` (see `vite.config.ts`) — no jsdom,
  no real `canvas`/`createImageBitmap`. New lib functions must be testable
  by stubbing those globals, the same way `store.test.ts` stubs `URL`.

## Approach

Only one approach was really on the table given the above constraints —
MIME-list filtering can't express "HEIC if decodable," and the Figma frame
doesn't define empty states (per `Dropzone.tsx`'s own comment), leaving
only "where does the spec say it goes" as the deciding factor:

1. **Acceptance** — fast MIME path for `image/jpeg|png|webp` (unconditional
   accept, no wait); for `image/heic|heif`, attempt `createImageBitmap`
   and accept only on success; everything else is skipped. This keeps the
   common case synchronous-feeling while still implementing "HEIC if
   decodable" literally.
2. **Thumbnails** — `store.add()` keeps its `(files) => void` signature.
   It appends slides immediately (full-res `url`, `thumb: undefined`), then
   fires an async per-slide job (`generateThumbnail`) that decodes once via
   `createImageBitmap`, draws to an `OffscreenCanvas` at a 160px max edge,
   and patches `slide.thumb` in when ready. If the slide was removed before
   the thumbnail lands, the orphaned thumbnail URL is revoked instead of
   applied. The track clip renders `thumb` when present, otherwise a flat
   placeholder (`--surface-media`, already a token) — it never uses the
   full-res `url` for a clip thumbnail, which is the actual fix for "100
   photos stall the page."
3. **Drop anywhere** — a single `window`-level drag/drop hook
   (`useGlobalDrop`) replaces the old per-component `onDrop`/`onDragOver`
   wiring, so a drop is only ever handled once. A `DropOverlay` renders
   full-page while a file drag (checked via `dataTransfer.types`, so a text
   or link drag doesn't trigger it) is over the window.
4. **Empty state** — moves from `Track` into `Player`, matching the issue
   text exactly ("a large, calm drop target in the preview area"). `Track`
   renders an empty (but still sized) track when there are no slides,
   instead of swapping in a dropzone.
5. **Skip feedback** — a small, self-clearing `notice`/`notify` pair on the
   store (additive to the documented shape), surfaced as muted text in
   `TimelineHeader`, next to the other transient indicators it already
   shows (the "N custom · Reset" chip).
6. **Remove control** — each clip's selectable area becomes its own button
   (`.clip__image`) inside a plain wrapping `div.clip`, with a sibling
   `.clip__remove` button — avoids nesting a `<button>` inside a
   `<button>`, which the prior single-button clip would have required.

## What's left to the builder

- Exact copy for the overlay ("Drop to add photos") and the skip message
  ("N file(s) skipped") — brief, matching the existing tone.
- Visual treatment of `.clip__remove` (icon, sizing, hover visibility) —
  follow the existing monochrome/no-border/no-shadow system and the
  trim-handle's hover-reveal precedent.
