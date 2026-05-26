# DWC CNC Visualizer

![Version](https://img.shields.io/badge/version-1.0.0-blue) ![License](https://img.shields.io/badge/license-GPL--3.0-green)

A [Duet Web Control](https://github.com/Duet3D/DuetWebControl) plugin that brings gSender-quality 3D CNC toolpath visualization to RepRapFirmware machines. Ported from [gSender](https://github.com/Sienci-Labs/gsender)'s Three.js rendering pipeline.

## Features

- 3D toolpath rendering with motion-type coloring (rapids, feeds, arcs)
- Live head position and processed-lines tracking during jobs
- Rotary A-axis support with helical interpolation
- Tool-change color cycling
- Camera presets, orbit/pan/zoom, perspective/orthographic toggle
- DRO, job progress, spindle status
- Dark/light theme

## Requirements

- Duet Web Control 3.5+
- RepRapFirmware 3.5+

## Install

1. Download `CNCVisualizer.zip` from [Releases](https://github.com/erikbuild/dwc-cnc-visualizer/releases)
2. In DWC, go to **Settings → Plugins → Install Plugin**
3. Select the ZIP file
4. The **CNC Toolpath** tab appears under the Job menu

## Build from source

```bash
pnpm install                        # dev dependencies
pnpm test                           # 132 tests, no browser needed
pnpm build                          # clone DWC, inject plugin, produce ZIP
DWC_VERSION=v3.6.2 pnpm build       # target a specific DWC release
```

The build script clones DWC, symlinks `src/` into `src/plugins/CNCVisualizer/`, builds with DWC's webpack, and packages the plugin chunk as an installable ZIP at `dist/CNCVisualizer.zip`.

## Architecture

Three isolated layers, each independently testable:

| Layer | Path | Dependencies | Purpose |
|-------|------|-------------|---------|
| Parsing | `src/gcode/` | None | Tokenize and virtualize gcode into typed arrays |
| Rendering | `src/three/` | Three.js | Scene composition, mesh, camera, controls |
| Bridge | `src/bridge/` | DWC Vuex | Connect live machine state to the renderer |

Vue components in `src/components/` are thin wrappers that delegate to the rendering layer.

## Credits

Visualization pipeline ported from [gSender](https://github.com/Sienci-Labs/gsender) by Sienci Labs.
Camera/controls from Three.js examples by Eberhard Graether, Mark Lundin, Simone Manini, and Luca Antiga.

## License

[GPL-3.0](LICENSE)
