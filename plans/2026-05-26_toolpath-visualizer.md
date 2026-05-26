# DWC CNC Toolpath Visualizer — Implementation Plan

## Context

The Voron Cascade CNC build is considering RRF + MillenniumOS + DWC as its control stack, but DWC's visualization is 3D-printer-oriented. gSender has the best CNC toolpath visualization in the hobby space. This plan ports gSender's Three.js rendering pipeline into a standalone DWC plugin so an RRF CNC gets gSender-quality visualization without a host PC.

Spec: `/Users/erik/Code/dwc-cnc-visualizer/specs/toolpath-visualizer.md`
gSender source: `/Users/erik/Code/Cascade-MOS/gsender/`

## Approach

Build a DWC 3.6.x plugin (Vue 2.7 + Vuetify 2.7) that reuses gSender's framework-agnostic parsing pipeline and Three.js scene objects. ~4,700 of ~5,400 source lines port near-verbatim. Only the React/Redux orchestration layer needs a full rewrite as Vue components.

Key technical decision: RRF exposes `job.filePosition` (bytes) not line numbers. We build a `byteOffsets` array during parsing and binary-search it at runtime to map byte position → frame index.

---

## Phase 1: Project Scaffolding (Small)

**Goal:** DWC plugin that builds to an installable ZIP and shows a placeholder route.

**Create:**
- `package.json` — deps: `three`; devDeps: `webpack`, `vue-loader`, `ts-loader`, `vitest`
- `tsconfig.json` — ES2020 target, strict mode
- `webpack.config.js` — vue/vuetify/vuex as externals, worker entry, ZIP output
- `plugin.json` — DWC manifest (id: `dwc-cnc-visualizer`, dwcVersion: `>=3.5`)
- `src/index.js` — `registerRoute` for CNC Visualizer page
- `src/CNCVisualizer.vue` — placeholder
- `src/Settings.vue` — placeholder
- `vitest.config.ts`, `.eslintrc.js`, `LICENSE` (GPL-3.0), `CLAUDE.md`

**Verify:** `npm run build` → ZIP. Manual install in DWC shows the route.

---

## Phase 2: GCode Parsing Pipeline (Large — test-heavy)

**Goal:** Port parser + virtualizer with comprehensive tests. Pure logic, no Three.js, no Vue.

**Create:**
- `src/types.ts` — `BasicPosition`, `BBox`, `Modal`, `FILE_TYPE` (extracted from gSender's scattered type definitions)
- `src/gcode/parser.ts` — near-verbatim from `GCodeParser.ts` (336 lines). Keep `scanLineFast` + `parseLine`
- `src/gcode/virtualizer.ts` — near-verbatim from `GCodeVirtualizer.ts` (1794 lines). Replace Node `EventEmitter` with a direct `onData` callback (the class only calls `emit('data')` in one place). Import types from local `types.ts`
- `tests/gcode/parser.test.ts` — tokenization: empty lines, comments, G0/G1 with XYZ, G2/G3 arcs with IJK, mixed G+M, F/S/T words, checksum, whitespace, invalid tokens
- `tests/gcode/virtualizer.test.ts` — modal state (G90/G91, G20/G21, G17-G19), position tracking, arc handling (CW/CCW/full-circle), G92 offsets, rotary A-axis, callback invocation (`addLine`/`addArcCurve`/`addCurve`), file stats, tool changes, time estimation, edge cases

**Verify:** `vitest run` — all green. No browser needed.

---

## Phase 3: Web Worker + Byte-Offset Tracking (Large)

**Goal:** Port the worker that builds typed arrays from gcode. Add `byteOffsets` for RRF progress tracking.

**Create:**
- `src/gcode/worker.ts` — adapted from `Visualize.worker.ts` (1350→~800 lines). Remove: laser branches, SVG paths, `spindleFrameSpeeds`, Redux references. Keep: `handlers.normal` (addLine/addCurve/addArcCurve), growable buffer helpers, rotary metadata parsing, progress posting. Add: `byteOffsets: Uint32Array` tracking byte position per frame
- `src/gcode/byte-offset.ts` — `binarySearchUpperBound(byteOffsets, target)` utility
- `src/three/theme.ts` — color constants from `constants.js`. Strip Redux `namespace-constants` and laser constants. Keep `DARK_THEME_VALUES`, `LIGHT_THEME_VALUES`, `TOOLPATH_COLOR_HEXES`, part-name constants
- `tests/gcode/worker.test.ts` — extract `processGCode()` from worker body for direct testing. Verify vertices, frames, colors, byteOffsets, rotary tessellation, tool-change coloring, progress messages, edge cases
- `tests/gcode/byte-offset.test.ts` — binary search: before-first, after-last, exact match, between elements, empty array

**Verify:** `vitest run` — all green.

---

## Phase 4: Three.js Scene Objects (Medium)

**Goal:** Port all scene objects and the renderer that composes them.

**Create:**
- `src/three/CombinedCamera.ts` — verbatim (302 lines)
- `src/three/TrackballControls.ts` — near-verbatim (690 lines). **Fix bug:** add missing `addEventListener` calls in constructor that gSender's TypeScript rewrite dropped. The `dispose()` removes listeners that were never attached
- `src/three/CoordinateAxes.ts` — verbatim (117 lines, add types)
- `src/three/GridPlane.ts` — verbatim from `GridLine.js` (70 lines, add types)
- `src/three/CuttingPointer.ts` — verbatim (57 lines, add types)
- `src/three/helpers.ts` — `getBoundingBox` only from `helpers.js`
- `src/three/ToolpathMesh.ts` — from `GCodeVisualizer.js` (457 lines). Remove `reduxStore.getState()` and `checkIfRotaryFile()` — pass `isRotaryFile` from file stats instead. Keep all frame/color/drawRange logic
- `src/three/ToolpathRenderer.ts` — new. Composes scene: WebGLRenderer + CombinedCamera + TrackballControls + axes + grid + pointer. API: `loadToolpath(data)`, `setFrameIndex(idx)`, `updatePointerPosition(x,y,z)`, `resetCamera()`, `setView(preset)`, `resize(w,h)`, `dispose()`. No Vue imports — takes an `HTMLElement` to mount into
- Tests for ToolpathMesh (geometry creation, frame indexing, color updates, draw range) and ToolpathRenderer (scene composition, lifecycle)

**Key reuse paths:**
- `GCodeVisualizer.js:64-104` → `ToolpathMesh.render()` (BufferGeometry + LineBasicMaterial)
- `GCodeVisualizer.js:118-256` → `ToolpathMesh.setFrameIndex()` (processed-lines coloring)
- `GCodeVisualizer.js:258-386` → `ToolpathMesh.greyOutLines()` (grey + yellow + planned state machine)
- `GCodeVisualizer.js:392-403` → `ToolpathMesh._hideProcessedVertices()` (setDrawRange)

**Verify:** `vitest run` — all green. Optional: standalone HTML page that instantiates ToolpathRenderer with hardcoded vertex data.

---

## Phase 5: Vue Components + DWC Bridge (Large)

**Goal:** Wire everything together. First phase requiring a live DWC instance for verification.

**Create:**
- `src/components/ToolpathScene.vue` — mounts Three.js canvas via `$refs.container`. `ResizeObserver` for responsive sizing. Props: `toolpathData`, `frameIndex`, `pointerPosition`. Calls renderer methods on prop changes. `beforeDestroy` calls `dispose()`
- `src/components/PositionReadout.vue` — DRO showing XYZA from Vuex `move.axes[]`
- `src/components/JobProgress.vue` — progress bar from `job.filePosition` / `job.file.size`, time from object model
- `src/components/ToolpathControls.vue` — camera reset, hide-processed toggle, show-rapids toggle, view presets (Top/Front/Right/Iso), ortho/perspective toggle
- `src/bridge/file-loader.ts` — downloads gcode via `/machine/file/{path}`, posts to worker, returns typed arrays + byteOffsets
- `src/bridge/machine-state.ts` — `createMachineStateBridge(store, renderer, byteOffsets)`. Watches `move.axes[]` → pointer position. Watches `job.filePosition` → binary search → frame index → setFrameIndex/greyOutLines. Returns `unsubscribe()`
- `src/CNCVisualizer.vue` — full layout: 70/30 split, ToolpathScene left, readout/progress/spindle right, controls toolbar bottom
- `src/index.js` — add `registerPluginContextMenuItem` for "View Toolpath" in Jobs list
- Tests for machine-state (mock Vuex store, verify renderer calls), file-loader (mock fetch), toolpath-scene (mount/destroy lifecycle)

**Verify:** Build ZIP, install in DWC on an RRF controller. Load gcode from Jobs tab → toolpath renders. Start job → pointer moves, lines grey out.

---

## Phase 6: Polish + Settings (Medium)

**Goal:** Settings persistence, theme support, all toggles, edge cases, documentation.

**Create/update:**
- `src/store.ts` — Vuex module for plugin settings (localStorage persistence)
- `src/Settings.vue` — full implementation: color pickers per theme part, camera defaults, toggle defaults
- Auto-load on job start: watch `job.file.fileName` in machine-state bridge
- Show/hide rapids (set G0 vertex alpha to 0 in color buffer)
- Dark/light theme respecting `store.state.settings.darkTheme`
- Spindle status from `spindles[0].active` / `spindles[0].state`
- Zoom-to-fit: compute bounding box, position camera to frame it
- `tests/integration/full-pipeline.test.ts` — end-to-end: gcode string → parsed → typed arrays → mesh → frame tracking
- `README.md` — installation, usage, development

**Verify:** Full manual QA with real CNC gcode on RRF controller. All toggles, camera presets, theme switching, settings persistence across reloads.

---

## Phase Dependencies

```
Phase 1 (Scaffolding)
   ↓
Phase 2 (Parser + Virtualizer)
   ↓
Phase 3 (Worker + Byte Offsets)
   ↓
Phase 4 (Three.js Scene)
   ↓
Phase 5 (Vue + DWC Bridge)
   ↓
Phase 6 (Polish + Settings)
```

Phases 2–4 are testable without DWC. Phase 5 is the integration point. Phase 6 is pure polish.
