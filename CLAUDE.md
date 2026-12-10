# Intercut

A minimal, browser-based slideshow video maker. Drop in images, set how long each
one shows, reorder them, pick a format, export an MP4 with hard cuts.

Everything runs in the browser: no server, no uploads, no accounts.
**"Your photos never leave your device" is the core promise** — never add an
upload, a network call carrying user media, analytics on file contents, or a
backend. The font is self-hosted for the same reason; don't swap it for a CDN.
The project is kept across reloads in IndexedDB, on-device only — see
**Persistence** below; that storage never leaves the device either.

## Settled decisions (do not revisit)

- **Stack**: Vite + React + TypeScript (strict), static single-page app. Not Next.js, not Astro.
- **Encoding**: WebCodecs H.264 + [Mediabunny](https://mediabunny.dev) for MP4 muxing.
  Not FFmpeg.wasm, not mp4-muxer (deprecated). Lazy-loaded on Export. No fallback —
  unsupported browsers get a clear message.
- **Hosting**: Cloudflare Workers Static Assets (not Pages). See `wrangler.jsonc`.
- **State**: Zustand, one store (`src/app/store.ts`).
- **Icons**: `@neaticons/react`, Rounded Line (1.5px stroke, 24px grid) — the same set
  the Figma file uses. Shapes that aren't in the set (ratio tiles, Fill, Fit, the brand
  mark) are drawn from the verbatim Figma path export, kept in `src/assets/*.svg`.
  Import every icon from `src/app/icons.tsx`, never from the package directly.
- **Font**: Inter, self-hosted via `@fontsource-variable/inter`.
- **Export**: 30 fps. Every duration rounds to whole frames.

## The design is the spec

**Figma: [Intercut](https://www.figma.com/design/up4JDs91QZc6VTEKGvPmZY/Intercut?node-id=10037-1139),
frame "Desktop – v14 (Neat icons)" (node `10037:1139`), 1440×1024.**

The implemented shell matches that frame to the pixel — every region, clip and the
playhead land within 1px. Before changing any layout number, read the frame with the
Figma MCP (`get_design_context` / `get_metadata`) and match it; don't invent spacing.
Components carry their Figma node id in a comment.

## Visual system (flat, monochrome)

**No borders, no shadows, no accent color.** Surfaces separate by tone. The UI is
grey; the photos bring the color. Use the tokens in `src/styles/tokens.css` — never
hardcode a hex. Token names mirror the Figma variables.

| Token                 | Value     | Use                                        |
| --------------------- | --------- | ------------------------------------------ |
| `--color-black`       | `#000000` | page, default duration chip                |
| `--color-neutral-50`  | `#0f0f0f` | inset wells: slider track, "custom" pill   |
| `--color-neutral-100` | `#171717` | panels: timeline, format rail, transport   |
| `--color-neutral-200` | `#262626` | raised: badges, selected tile, slider fill |
| `--color-neutral-300` | `#404040` | media placeholder                          |
| `--color-neutral-500` | `#737373` | muted text, trim handles, idle icons       |
| `--color-neutral-600` | `#a3a3a3` | secondary text                             |
| `--color-neutral-900` | `#f5f5f5` | primary text, Export pill, playhead        |

- **Selected is a raised tone**, not a ring. Rings are for keyboard focus only.
- **Type**: Inter at 12px/18px and 14px/20px, weights 400/500/600, tracking −0.2px.
- **Radii**: 100px pills · 16px timeline · 14px rail · 13px clip · 12px player and
  slider · 10px rail tile · 9px clip image · 8px tooltip · 6px chip · 5px kbd.
- **Hit areas**: every interactive element gets at least a 32×32px hit target, bigger
  where the control reads small (e.g. the clip remove button, a duration chip). Add a
  transparent `::before` with a negative `inset` on the control (which needs
  `position: relative` or `absolute`) rather than enlarging its visual box — the
  Figma size stays exact, only the clickable area grows.

## Layout (no side panel)

Black page, 8px padding, three stacked regions:

1. **Top bar** (48px) — 24px white mark, "Slideshow / Untitled"; off-white **Export MP4**
   pill with download icon and a ⌘E chip, full bar height.
2. **Canvas** — a dithered glow behind a centered stage: a 44px balance spacer, the
   player at the chosen ratio (600px tall), then the **format rail** on its right
   (five ratio tiles drawn to shape, a divider, Fill and Fit). Hovering a ratio shows
   a tooltip with the ratio and its export pixels. Beneath: the **transport** —
   prev/next in one pill, play in its own, then `0:00.9 / 4.2s`.
3. **Timeline** — a panel with a header (title, count badge, total, "N custom · Reset",
   the "Each image" slider, + Add) over the **track**.

## The track

A clip's width is its duration: **200px per second**, with an **8px gap** between clips
holding the trim handle. That gap is part of the geometry — the ruler, ticks and
playhead all step over it, or labels drift away from the cuts they mark. A time landing
exactly on a cut belongs to the outgoing clip's edge.

All of this is in `src/lib/track.ts` (`layoutClips`, `timeToX`, `xToTime`, `rulerMarks`,
`trimPositions`). Ruler labels every second, ticks every quarter second.

## Duration model

Global default (**0.6s**) plus an optional per-clip `override`.

- An override wins; otherwise the clip uses the default.
- **Changing the default never touches overrides.** Reset (`clearOverrides`) clears all.
- Export is 30 fps and every duration is rounded to whole frames **before** it is shown
  or summed, so the preview and the file agree exactly.
- A clip with its own duration inverts its chip: white on black becomes black on white.

In `src/lib/duration.ts` (`resolveDuration`, `roundToFrames`, `totalDuration`,
`totalFrames`, `startTimes`, `clipIndexAt`, `formatTimecode`, `formatDuration`).
**Never do duration arithmetic inline** — call these.

## Export sizes

The short edge is 1080: 1080×1920, 1080×1350, 1080×1080, 1440×1080, 1920×1080.
`src/lib/ratio.ts` (`frameSize`, `formatFrameSize`, `fitInside`).

## Folder layout

```
src/app/        shell (App, TopBar), store.ts, icons.tsx
src/assets/     Figma SVG exports and the canvas glow
src/features/
  import/       file picker, drop handling
  timeline/     header, duration slider, track
  preview/      canvas, player, transport
  format/       ratio rail, Fill/Fit, tooltip
  export/       Export button; the encoder is lazy-loaded here
src/lib/        pure logic, no React: duration, track, ratio, reorder, id
src/styles/     tokens.css (tokens + base reset)
```

`src/lib` is pure and unit-tested. Keep logic there, not in components; features hold
UI. Co-locate a component's CSS next to it (`Thing.tsx` + `Thing.css`).

## Store

`useProject` in `src/app/store.ts`:

```ts
slides: { id, file, url, thumb?, override? }[]
name: string                   // video name, "Untitled" in the top bar when empty
defaultDuration: number        // 0.6
ratio: '9:16' | '4:5' | '1:1' | '4:3' | '16:9'   // default '4:3'
fit: 'fill' | 'fit'
time: number                   // playhead, seconds
playing: boolean
selectedId: string | null
history: History<ProjectSnapshot>  // undo/redo stack; see Undo/redo below
canUndo: boolean
canRedo: boolean
```

Actions: `setName(name)`, `add(files)`, `remove(id)`, `reorder(from, to)`,
`setOverride(id, seconds?)`, `clearOverrides()`, `setDefault(seconds)`, `setRatio(r)`,
`setFit(f)`, `select(id)`, `seek(seconds)`, `step(±1)`, `togglePlay()`, `advance(delta)`,
`notify(message)`, `setScrubbingDefault(bool)`, `setThumb(id, thumb)`, `undo()`, `redo()`,
`newProject()`, `restore(snapshot)`.

`url` is an object URL for the File; `remove` revokes it. In dev the store is exposed
as `window.__store` for console and screenshot driving.

## Undo/redo

`slides`, `name`, `defaultDuration`, `ratio` and `fit` — the same fields that get
persisted (see **Persistence**) — are tracked by a ~50-step undo/redo stack in
`src/lib/history.ts` (`createHistory`, `record`, `undo`, `redo`, pure and
framework-free). `time`, `playing` and `selectedId` are not tracked: scrubbing or
selecting a clip isn't an edit worth an undo step. A continuous gesture (a trim drag,
the "Each image" slider) coalesces into one step via `record`'s `coalesce` flag, gated
in the store by `scrubbingDefault`. ⌘Z undoes, ⇧⌘Z/⌘Y redoes; `?` opens a shortcuts
sheet listing every shortcut. All of this lives in `src/app/useShortcuts.ts`.

## Persistence

The project (slide files as Blobs, order, overrides, name, default duration, ratio,
fit) is saved to IndexedDB on-device, debounced, via `src/features/persistence/db.ts`
(the only module that touches `indexedDB` directly) and `src/lib/persistence.ts` (the
pure mapping to/from the stored shape). `src/features/persistence/usePersistProject.ts`
wires it to the store: it restores the saved project on mount (regenerating object URLs
and thumbnails, since neither survives a reload) and saves again a short debounce after
every tracked change. A save failure (e.g. a full quota) shows the existing notice and
leaves the project working in memory — nothing is retried silently. "New" (top bar
overflow menu) clears the project; like every other edit, it's a normal undo step.

## Not built yet

Nothing from this wave. (Trim-handle dragging, previously listed here, shipped in
INT-11.)

## Commands

```bash
npm run dev        # Vite dev server
npm run build      # tsc + vite build -> dist/
npm run lint       # ESLint
npm run typecheck  # tsc, no emit
npm test           # Vitest (run once)
npm run format     # Prettier
npm run deploy     # build, then wrangler deploy -> Cloudflare Workers
```

Run `lint`, `typecheck`, `test` and `build` before claiming work is done.

**Deploying is Ahmed's call — never run `npm run deploy` unless he asks for it.**
It ships to production at **https://intercut.intercut.workers.dev** and needs
`npx wrangler login` first. Static assets only; there is no Worker script, so a
deploy is just a new copy of `dist/`. The app sets no custom response headers and
needs none: WebCodecs only wants a secure context, which the `workers.dev`
hostname gives. Don't add COOP/COEP — nothing here uses `SharedArrayBuffer`.
