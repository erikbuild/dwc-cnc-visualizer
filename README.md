# DWC CNC Visualizer

A Duet Web Control plugin that brings gSender-quality 3D CNC toolpath visualization to RepRapFirmware machines.

![License](https://img.shields.io/badge/license-GPL--3.0-blue)

## What it does

Renders CNC toolpath files as interactive 3D visualizations inside DWC, with live progress tracking during jobs. Ported from [gSender](https://github.com/Sienci-Labs/gsender)'s visualization pipeline.

- 3D toolpath rendering with motion-type coloring (G0 rapids, G1/G2/G3 feed moves)
- Live head position marker driven by RRF's object model
- Processed-lines greying and hide-processed-lines mode
- Rotary A-axis support with helical interpolation
- Tool-change color cycling
- Camera presets (top, front, right, isometric), orbit/pan/zoom, perspective/orthographic toggle
- DRO, job progress, spindle status
- Dark and light theme support

## Requirements

- Duet Web Control 3.5+
- RepRapFirmware 3.5+
- A CNC machine configuration (spindle, not extruder)

## Installation

Download the latest `CNCVisualizer.zip` from [Releases](https://github.com/erikbuild/dwc-cnc-visualizer/releases) and install via DWC Settings → Plugins → Install Plugin.

## Building from source

The plugin is built within DWC's source tree:

```bash
npm install          # Install dev dependencies (vitest, types)
npm test             # Run tests (133 tests, no browser needed)
npm run build        # Clone DWC, inject plugin, build, extract ZIP
```

The build script (`scripts/build.sh`) handles cloning DWC, symlinking the plugin source into `src/plugins/CNCVisualizer/`, building, and packaging the result as an installable ZIP.

Set `DWC_VERSION` to target a specific DWC release:

```bash
DWC_VERSION=v3.6.2 npm run build
```

## Architecture

```
src/
├── gcode/           # Parsing pipeline (no Vue, no Three.js)
│   ├── parser.ts    # GCode tokenizer
│   ├── virtualizer.ts  # Semantic parser (modal state, motion events)
│   ├── process.ts   # Vertex generation (typed arrays for Three.js)
│   ├── worker.ts    # Web Worker entry point
│   └── byte-offset.ts  # Binary search for RRF progress tracking
├── three/           # Three.js scene objects (no Vue)
│   ├── ToolpathRenderer.ts  # Scene composition and render loop
│   ├── ToolpathMesh.ts      # BufferGeometry with progress coloring
│   ├── CombinedCamera.ts    # Perspective/orthographic switcher
│   ├── TrackballControls.ts # Orbit/pan/zoom interaction
│   └── ...                  # Axes, grid, pointer, theme, helpers
├── bridge/          # Connects DWC's Vuex store to Three.js
│   ├── file-loader.ts     # Downloads gcode from controller
│   └── machine-state.ts   # Vuex watchers → renderer updates
├── components/      # Vue 2.7 components
│   ├── ToolpathScene.vue     # Three.js canvas wrapper
│   ├── PositionReadout.vue   # DRO
│   ├── JobProgress.vue       # Progress bar
│   └── ToolpathControls.vue  # Camera/display controls
├── CNCVisualizer.vue  # Main route (70/30 operator layout)
├── Settings.vue       # Plugin settings tab
├── store.ts           # Settings persistence (localStorage)
└── index.js           # DWC plugin entry point
```

The layers are intentionally separated: `gcode/` has no rendering dependencies, `three/` has no Vue dependencies, and `bridge/` is the thin adapter between them. This makes the parsing and rendering layers independently testable.

## Progress tracking

RRF exposes `job.filePosition` (byte offset) rather than a line number. During parsing, we build a `byteOffsets` array mapping each visualization frame to its source byte position. At runtime, a binary search maps the live file position to a frame index, driving the processed-lines visualization.

## Credits

Visualization pipeline ported from [gSender](https://github.com/Sienci-Labs/gsender) by Sienci Labs (GPL-3.0).
Three.js camera and controls based on Three.js examples by Eberhard Graether, Mark Lundin, Simone Manini, and Luca Antiga.

## License

GPL-3.0 — see [LICENSE](LICENSE).
