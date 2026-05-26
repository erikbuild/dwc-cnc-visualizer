# DWC CNC Visualizer

A Duet Web Control plugin that ports gSender's 3D CNC toolpath visualization to RRF machines.

## Project structure

- `src/` — Plugin source. Designed to be symlinked into DWC's `src/plugins/CNCVisualizer/` for building
- `src/gcode/` — GCode parsing pipeline (parser, virtualizer, worker). No Vue or Three.js dependencies
- `src/three/` — Three.js scene objects (renderer, mesh, camera, controls). No Vue dependencies
- `src/bridge/` — Connects DWC's Vuex store to the Three.js scene
- `src/components/` — Vue components
- `tests/` — Vitest test suites, mirroring src/ structure
- `scripts/build.sh` — Builds plugin by injecting into DWC's webpack build
- `specs/` — Project specification
- `plans/` — Implementation plans

## Build

Plugin is built within DWC's source tree (not standalone webpack):
```bash
npm run build    # Clones DWC, symlinks plugin, builds, extracts ZIP
npm test         # Runs vitest (independent of DWC build)
```

## Architecture layers

1. **gcode/** — Pure logic, framework-agnostic. Testable with vitest alone
2. **three/** — Three.js only, no Vue. Takes an HTMLElement to mount into
3. **bridge/** — Thin adapter between DWC's Vuex store and the Three.js renderer
4. **components/** — Vue 2.7 components. Minimal logic — delegate to three/ layer

## Conventions

- All code files start with two ABOUTME: comment lines
- One True Brace Style (opening brace on same line)
- TypeScript strict mode
- GPL-3.0 license (matching gSender and DWC)
- Ported code retains Sienci Labs attribution per GPL-3.0

## DWC plugin API

Plugin imports resolve relative to DWC's source tree:
- `import { registerRoute } from '../../routes'` — route registration
- Vuex store access via `this.$store.state.machine.model` — RRF object model

## Key data flow

```
gcode file on controller SD
  -> file-loader.ts downloads via /machine/file/{path}
  -> worker.ts parses in Web Worker (parser -> virtualizer -> vertex generation)
  -> ToolpathMesh.ts builds Three.js BufferGeometry
  -> machine-state.ts watches Vuex for live position + job.filePosition
  -> byte-offset binary search maps filePosition -> frame index
  -> ToolpathMesh.setFrameIndex() greys out / hides processed lines
```

## Testing

```bash
npm test              # all tests
npx vitest run tests/gcode/   # just parsing tests
```

Tests for gcode/ and three/ layers run without DWC or a browser.
Vue component tests may need jsdom environment.
