# DWC CNC Toolpath Visualizer — Spec

## Overview

A Duet Web Control plugin that brings gSender-quality 3D toolpath visualization to RepRapFirmware CNC machines. The plugin registers a dedicated CNC operator route in DWC that shows a live 3D toolpath view as the primary UI element, with position readout and job progress alongside it — matching gSender's visual experience as closely as possible within DWC's plugin architecture.

### Why this exists

DWC's default UI is 3D-printer-oriented. The existing GCode Viewer plugin (Sindarius) uses Babylon.js and is layer-based — designed for additive, not subtractive. gSender has the best CNC toolpath visualization in the hobby space: motion-type coloring, processed-lines-hide, live head tracking, rotary support. This plugin ports that pipeline into DWC so an RRF-based CNC (like a Voron Cascade on a BTT Scylla) gets the same visual experience without needing a host PC running gSender.

### Context

Part of the [Cascade-MOS](../README.md) project — adapting MillenniumOS + RepRapFirmware + DWC for a Voron Cascade CNC. See the [DWC vs gSender comparison](../../Cascade-MOS/Duet%20Web%20Control%20vs%20gSender.md) for the full feature gap analysis that motivated this work.

## Target platform

- **DWC 3.6.x** (latest stable as of 2026-05-26)
- **Vue 2.7.16** + **Vuetify 2.7.2** + **Vuex 3.6.2** (DWC's framework stack)
- **Three.js** for 3D rendering (matching gSender's library choice)
- **RepRapFirmware 3.5+** object model via WebSocket patch subscription

## What we're porting from gSender

gSender's visualization pipeline is cleanly separable. The parsing and vertex-generation stages are framework-agnostic — they don't depend on React, Redux, or Electron. The pieces we're adapting:

| gSender source | What it does | Adaptation needed |
|---|---|---|
| `GCodeParser.ts` (336 lines) | Tokenizes gcode lines into `[letter, value]` word tuples | Minimal — strip CNCjs/Grbl `$` command handling we don't need for RRF |
| `GCodeVirtualizer.ts` (1794 lines) | Semantic parser — tracks modal state, handles G0/G1/G2/G3/G4, emits motion events via EventEmitter | Minimal — remove grblHAL-specific EEPROM assumptions, keep the motion/modal/position logic |
| `Visualize.worker.ts` (1350 lines) | Web Worker that drives the virtualizer and builds typed arrays (Float32Array vertices, Uint32Array frame indices, Float32Array RGBA colors) | Remove laser mode, SVG path generation, Redux coupling. Keep normal + rotary handlers |
| `GCodeVisualizer.js` (457 lines) | Three.js mesh builder — creates BufferGeometry + LineBasicMaterial, handles setFrameIndex/greyOutLines/hideProcessedVertices | Adapt from class-with-Redux to standalone class consumed by Vue component |
| `CuttingPointer.jsx` | Three.js SphereGeometry for live head position marker | Rewrite as plain Three.js object (remove React wrapper) |
| `CombinedCamera.ts` | Perspective/orthographic camera switcher | Port directly |
| `TrackballControls.ts` | Orbit/pan/zoom mouse interaction | Port directly |
| `CoordinateAxes.js` | XYZ axis indicator lines in the scene | Port directly |
| `GridLine.js` | Work surface grid plane | Port directly |

**Not porting:** SVGVisualizer, LaserPointer, laser color pipeline, gSender's Redux store integration, Electron-specific code, the secondary visualizer, WatchDirectory, file-browser UI.

### Licensing

gSender is GPL-3.0. DWC is GPL-3.0. This plugin will be GPL-3.0. The ported parsing pipeline is a derivative work and will retain attribution to Sienci Labs per the license.

## Architecture

### DWC plugin structure

```
dwc-cnc-visualizer/
├── plugin.json                     # DWC plugin manifest
├── src/
│   ├── index.js                    # Plugin entry — registerRoute + registerSettingTab
│   ├── CNCVisualizer.vue           # Main route component (the "CNC operator view")
│   ├── Settings.vue                # Plugin settings tab (colors, camera defaults, etc.)
│   ├── components/
│   │   ├── ToolpathScene.vue       # Vue wrapper around the Three.js canvas
│   │   ├── PositionReadout.vue     # DRO showing X/Y/Z/A machine + user position
│   │   ├── JobProgress.vue         # File progress bar + time estimate
│   │   └── ToolpathControls.vue    # Camera reset, hide-processed toggle, zoom-to-fit
│   ├── three/                      # Three.js scene objects (no Vue dependency)
│   │   ├── ToolpathRenderer.ts     # Scene setup, camera, controls, render loop
│   │   ├── ToolpathMesh.ts         # BufferGeometry + LineBasicMaterial (from GCodeVisualizer.js)
│   │   ├── CuttingPointer.ts       # Head position sphere
│   │   ├── CombinedCamera.ts       # Perspective/ortho switcher
│   │   ├── TrackballControls.ts    # Orbit/pan/zoom
│   │   ├── CoordinateAxes.ts       # XYZ indicator
│   │   ├── GridPlane.ts            # Work surface grid
│   │   └── theme.ts                # Color constants (motion types, background, grid)
│   ├── gcode/                      # Parsing pipeline (no Vue, no Three.js dependency)
│   │   ├── parser.ts               # Adapted from GCodeParser.ts
│   │   ├── virtualizer.ts          # Adapted from GCodeVirtualizer.ts
│   │   └── worker.ts               # Web Worker — adapted from Visualize.worker.ts
│   └── bridge/                     # Connects DWC's Vuex store to the Three.js scene
│       ├── machine-state.ts        # Vuex watcher → scene updates (position, job progress)
│       └── file-loader.ts          # Downloads gcode from controller, posts to worker
├── specs/
│   └── toolpath-visualizer.md      # This file
├── plans/                          # Implementation plans
└── package.json
```

### Data flow

```
User selects a gcode file in DWC Jobs tab
         │
         ▼
file-loader.ts downloads file via /machine/file/{path}
         │
         ▼
Posts file content to worker.ts (Web Worker)
         │
         ▼
worker.ts runs: parser.ts → virtualizer.ts → vertex generation
         │
         ▼
Worker posts back: { vertices: Float32Array, frames: Uint32Array, colors: Float32Array }
         │                                                              (transferable buffers)
         ▼
ToolpathMesh.ts builds THREE.BufferGeometry + THREE.Line
         │
         ▼
ToolpathRenderer.ts adds mesh to scene, starts render loop
         │
         ▼
machine-state.ts watches Vuex store:
  - move.axes[].machinePosition → updates CuttingPointer position
  - job.filePosition → maps to frame index → drives setDrawRange / greyOutLines
```

### Progress tracking: the byte-offset problem

RRF's object model exposes `job.filePosition` (byte offset in the file) but not a line number. gSender tracks progress by line number (frame index). We need to bridge this gap.

**Approach:** During parsing in the worker, build a `byteOffsets: Uint32Array` alongside the `frames` array. For each gcode line that produces a frame, record the byte offset where that line starts in the file. When `job.filePosition` updates from the Vuex store, binary-search `byteOffsets` to find the corresponding frame index, then call `setFrameIndex()` / `greyOutLines()` on the mesh.

This gives us approximate but fast progress tracking. The approximation error is at most one gcode line (because `filePosition` may land mid-line), which is visually imperceptible.

```typescript
// Built during parsing
byteOffsets[frameIndex] = byteOffsetOfLineStart;

// At runtime, when job.filePosition updates
const frameIndex = binarySearchUpperBound(byteOffsets, filePosition);
toolpathMesh.setFrameIndex(frameIndex);
toolpathMesh.greyOutLines(frameIndex);
cuttingPointer.position.copy(toolpathMesh.getCurrentLocation());
```

## UI layout

The plugin registers a route that provides a dedicated CNC operator view. Goal: match gSender's layout as closely as DWC's plugin system allows.

```
┌──────────────────────────────────────────────────────────────┐
│  DWC navigation bar (existing)                    [CNC View] │
├──────────────────────────────────────────────────────────────┤
│                                              │  Position     │
│                                              │  ┌──────────┐ │
│                                              │  │ X  12.500 │ │
│          3D Toolpath View                    │  │ Y  45.200 │ │
│          (Three.js canvas)                   │  │ Z  -3.100 │ │
│                                              │  │ A   0.000 │ │
│          ~70% width                          │  └──────────┘ │
│                                              │               │
│                                              │  Job          │
│                                              │  ┌──────────┐ │
│                                              │  │ ████░░ 62%│ │
│                                              │  │ 14:32 rem │ │
│                                              │  └──────────┘ │
│                                              │               │
│                                              │  Spindle      │
│                                              │  ┌──────────┐ │
│                                              │  │ ● 18000rpm│ │
│                                              │  └──────────┘ │
├──────────────────────────────────────────────┴───────────────┤
│  [Reset Camera] [Zoom Fit] [Top] [Front] [Right]  │
│  [☑ Hide Processed] [☑ Show Rapids] [Ortho/Persp]  │
└──────────────────────────────────────────────────────────────┘
```

### Color scheme (matching gSender defaults)

| Element | gSender default (dark theme) | Purpose |
|---|---|---|
| Background | `#111111` | Scene background |
| G0 (rapid) | Semi-transparent, distinct color | Travel moves — visually de-emphasized |
| G1 (linear feed) | Bright primary color | Cutting moves |
| G2/G3 (arc feed) | Same as G1 or slight variant | Cutting arcs |
| Processed/run | Grey, low opacity (`0.3`) | Already-cut portions |
| Planned (current) | Yellow | Segment currently being cut |
| Grid | Subtle grey | Work surface reference |
| Axes | R/G/B for X/Y/Z | Orientation indicator |
| Cutting pointer | Bright, opaque sphere | Current tool position |

These should be user-configurable via the Settings tab (stored in DWC's localStorage, matching how Sindarius stores its settings).

## Feature scope

### In scope (v1)

- **3D toolpath rendering** — Full gcode file rendered as Three.js lines with per-vertex motion-type coloring
- **Live progress tracking** — Processed lines greyed out or hidden via `setDrawRange`, driven by `job.filePosition`
- **Cutting pointer** — Sphere at current machine position, driven by `move.axes[].machinePosition`
- **Rotary (A-axis) support** — gSender's helical interpolation for A-axis rotation, cylinder diameter offset from gcode comments
- **Camera controls** — Orbit, pan, zoom via TrackballControls. Preset views (top, front, right, isometric). Perspective/orthographic toggle
- **Coordinate axes + grid** — Visual reference matching gSender's scene furniture
- **Hide processed lines toggle** — User can choose between greying and hiding
- **Show/hide rapids toggle** — G0 moves can be toggled off for clarity
- **Zoom to fit** — Auto-frame the toolpath bounding box
- **Dark/light theme** — Respects DWC's theme setting, with color overrides in plugin settings
- **DRO (position readout)** — Machine position and user position for all configured axes
- **Job progress** — Percentage, elapsed time, estimated remaining time (from RRF's object model)
- **Spindle status** — Current RPM and state from `spindles[].active` / `spindles[].state`
- **Tool-change coloring** — Different colors per tool (gSender cycles a palette on T commands)
- **File loading** — Load from controller SD via Jobs tab context menu ("View Toolpath") or automatically when a job starts

### In scope (v1, stretch)

- **Bounding box outline** — Wireframe box showing the job's XYZ extents
- **Soft limits visualization** — Overlay machine travel limits from `move.axes[].min` / `move.axes[].max`

### Out of scope

- **Laser mode** — Not needed for CNC mill
- **SVG fallback renderer** — Not needed; all target browsers support WebGL
- **Gamepad/pendant support** — Separate plugin concern; out of scope for visualization
- **Gcode editing** — DWC already has a text editor; we don't need to embed one
- **Material removal simulation** — Showing the stock being cut away. Computationally expensive, different problem entirely
- **Surfacing/wizard gcode generation** — Separate plugin
- **Job control buttons** — Start/pause/cancel are in DWC's existing UI; we show status, not duplicate controls

## Technical constraints

### DWC plugin system limits

- Plugins **can** register new routes, settings tabs, and menu items
- Plugins **can** access the full Vuex store (machine object model)
- Plugins **cannot** modify existing DWC components or replace built-in routes
- Plugins **cannot** add context menu items to the Jobs file list (correction: Sindarius does this via `registerPluginContextMenuItem`, so this IS possible)

### RRF object model gaps

- **No current line number** — Only `job.filePosition` (bytes). Solved by byte-offset lookup table (see above)
- **Update rate is event-driven** — Position updates come via WebSocket patches when values change. During active cutting this is sub-second, which is sufficient for visualization. During rapids the position may jump — the cutting pointer will teleport, which matches physical reality
- **No gcode lookahead visibility** — We can't see what RRF's motion planner has buffered. The "planned" (yellow) segment in gSender won't have a direct equivalent. We'll show current-and-future as the default color and only grey/hide what's been confirmed executed

### Three.js in a Vue 2 component

Three.js manages its own render loop and DOM (a `<canvas>`). The Vue component's job is:
1. Mount: create the Three.js renderer, attach canvas to a `<div ref="container">`
2. Resize: watch container dimensions, update camera aspect + renderer size
3. Data: pass parsed geometry to the scene when the worker returns
4. Updates: forward Vuex state changes to the scene objects
5. Unmount: dispose Three.js resources (geometries, materials, textures, renderer)

The Three.js code in `src/three/` should have **zero Vue imports**. The Vue component in `ToolpathScene.vue` is the only bridge. This keeps the rendering layer testable and portable.

### Performance considerations

- **Web Worker for parsing** — Large gcode files (100k+ lines) must not block the UI thread. gSender already does this; we keep the pattern
- **Typed array transfer** — Use `postMessage` with transferable buffers so vertex data moves to the main thread without copying
- **setDrawRange vs. color updates** — `setDrawRange` is the fast path for hiding processed lines (no buffer rewrite). Color-based progress (grey + yellow) requires per-frame buffer updates but is bounded by the frame delta, not total vertex count
- **Rotary tessellation** — A-axis moves are tessellated at 5° intervals (gSender's default). For large rotary files this generates many vertices. Monitor memory and consider a "lite mode" toggle that increases the interval

## Dependencies

| Package | Purpose | Version |
|---|---|---|
| `three` | 3D rendering | `^0.170.0` (latest stable compatible with our needs) |
| `vue` | Already provided by DWC | `^2.7.16` (don't bundle) |
| `vuetify` | Already provided by DWC | `^2.7.2` (don't bundle) |
| `vuex` | Already provided by DWC | `^3.6.2` (don't bundle) |

Three.js is the only dependency we bundle. Vue/Vuetify/Vuex are externals provided by DWC at runtime.

## Build & packaging

The plugin builds to a ZIP file installable via DWC Settings → Plugins:

```
dwc-cnc-visualizer.zip
├── plugin.json
└── dwc/
    ├── CNCVisualizer.js          # Webpack chunk (Vue component + Three.js)
    ├── CNCVisualizer.js.map
    ├── worker.js                  # Web Worker bundle (gcode pipeline)
    └── worker.js.map
```

Build tooling: Webpack 5 (matching DWC's own build system), with `vue` / `vuetify` / `vuex` as externals.

## Open questions

1. **Plugin context menu integration** — Sindarius registers "View 3D" in the Jobs file list. We should do the same ("View Toolpath"). Need to verify the `registerPluginContextMenuItem` API is still available in DWC 3.6.
2. **Auto-load on job start** — Should the visualizer automatically load the toolpath when a job starts running, even if the user hasn't explicitly opened the file? This would require watching `job.file.fileName` in the Vuex store and auto-fetching.
3. **DWC inline panel vs. full route** — The spec assumes a full route (like Sindarius). An alternative is a dashboard panel widget. DWC's plugin system may not support custom dashboard panels yet — need to verify. A full route is the safe path.
4. **Multiple files** — If the user loads a new file while one is displayed, we unload the old geometry and parse the new one. No multi-file support needed.
