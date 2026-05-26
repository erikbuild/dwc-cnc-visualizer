// ABOUTME: End-to-end integration test — gcode string through parsing, vertex generation, and mesh.
// ABOUTME: Validates the complete data flow without requiring a browser or DWC.

import { describe, it, expect, beforeAll } from 'vitest';
import { processGCode } from '@/gcode/process';
import { binarySearchUpperBound } from '@/gcode/byte-offset';
import { ToolpathMesh } from '@/three/ToolpathMesh';
import { DARK_THEME_VALUES } from '@/three/theme';

const storage: Record<string, string> = {};
beforeAll(() => {
  (globalThis as any).localStorage = {
    getItem: (key: string) => storage[key] ?? null,
    setItem: (key: string, value: string) => { storage[key] = value; },
    removeItem: (key: string) => { delete storage[key]; },
    clear: () => { for (const k in storage) delete storage[k]; },
  };
});

const REALISTIC_GCODE = [
  '; Test CNC job',
  'G21 G90',
  'G0 Z10',
  'M3 S18000',
  'G4 P2',
  'T1 M6',
  'G0 X0 Y0',
  'G0 Z1',
  'G1 Z-2 F200',
  'G1 X50 F800',
  'G1 Y30',
  'G2 X60 Y40 I10 J0',
  'G3 X50 Y50 I-5 J5',
  'G1 X0 Y0',
  'G0 Z10',
  'T2 M6',
  'G0 X10 Y10',
  'G1 Z-1 F150',
  'G1 X40 Y40 F600',
  'G0 Z10',
  'M5',
  'M2',
].join('\n');

describe('full pipeline integration', () => {
  it('processes realistic gcode into typed arrays', () => {
    const result = processGCode({ content: REALISTIC_GCODE, theme: DARK_THEME_VALUES });

    expect(result.vertices.length).toBeGreaterThan(0);
    expect(result.vertices.length % 3).toBe(0);
    expect(result.frames.length).toBeGreaterThan(0);
    expect(result.colors.length).toBe((result.vertices.length / 3) * 4);
    expect(result.byteOffsets.length).toBe(result.frames.length);
  });

  it('produces correct bounding box', () => {
    const result = processGCode({ content: REALISTIC_GCODE, theme: DARK_THEME_VALUES });

    expect(result.info.bbox.min.x).toBeLessThanOrEqual(0);
    expect(result.info.bbox.max.x).toBeGreaterThanOrEqual(50);
    expect(result.info.bbox.min.z).toBeLessThanOrEqual(-2);
    expect(result.info.bbox.max.z).toBeGreaterThanOrEqual(10);
  });

  it('detects tool changes', () => {
    const result = processGCode({ content: REALISTIC_GCODE, theme: DARK_THEME_VALUES });
    expect(result.info.toolchanges.length).toBeGreaterThanOrEqual(2);
  });

  it('generates arcs with more vertices than linear moves', () => {
    const linearOnly = 'G0 X0 Y0\nG1 X10 Y0 F500\n';
    const withArc = 'G0 X0 Y0\nG2 X10 Y0 I5 J0 F500\n';

    const linearResult = processGCode({ content: linearOnly, theme: DARK_THEME_VALUES });
    const arcResult = processGCode({ content: withArc, theme: DARK_THEME_VALUES });

    expect(arcResult.vertices.length).toBeGreaterThan(linearResult.vertices.length);
  });

  it('byte offsets enable progress tracking via binary search', () => {
    const result = processGCode({ content: REALISTIC_GCODE, theme: DARK_THEME_VALUES });

    // Byte offset for frame 0 should be at or near the start
    expect(result.byteOffsets[0]).toBeLessThan(50);

    // Binary search should find valid frame indices
    const midFilePos = Math.floor(REALISTIC_GCODE.length / 2);
    const frameIdx = binarySearchUpperBound(result.byteOffsets, midFilePos);
    expect(frameIdx).toBeGreaterThan(0);
    expect(frameIdx).toBeLessThan(result.frames.length);
  });

  it('feeds typed arrays into ToolpathMesh without errors', () => {
    const result = processGCode({ content: REALISTIC_GCODE, theme: DARK_THEME_VALUES });
    const mesh = new ToolpathMesh(DARK_THEME_VALUES);

    const group = mesh.render(
      { vertices: result.vertices, frames: result.frames },
      result.colors,
    );

    expect(group.children).toHaveLength(1);
    expect(mesh.frames.length).toBe(result.frames.length);

    const loc = mesh.getCurrentLocation();
    expect(loc.x).toBeTypeOf('number');
    expect(loc.y).toBeTypeOf('number');
    expect(loc.z).toBeTypeOf('number');
  });

  it('frame index progression works through the full toolpath', () => {
    const result = processGCode({ content: REALISTIC_GCODE, theme: DARK_THEME_VALUES });
    const mesh = new ToolpathMesh(DARK_THEME_VALUES);
    mesh.render({ vertices: result.vertices, frames: result.frames }, result.colors);

    // Advance through several frame indices
    for (let i = 0; i < Math.min(result.frames.length, 10); i++) {
      mesh.setFrameIndex(i);
      expect(mesh.frameIndex).toBe(i);
    }
  });

  it('handles rotary gcode', () => {
    const rotaryGcode = [
      'G21 G90',
      'G0 X0 A0',
      'G1 X10 A45 F500',
      'G1 X20 A90',
      'G1 X30 A180',
      'G1 X40 A360',
    ].join('\n');

    const result = processGCode({ content: rotaryGcode, theme: DARK_THEME_VALUES });

    expect(result.vertices.length).toBeGreaterThan(0);
    expect(result.info.fileType).toBe('ROTARY');
  });

  it('settings round-trip through localStorage', async () => {
    const { getSettings, updateSettings, resetSettings } = await import('@/store');

    const initial = getSettings();
    expect(initial.hideProcessedLines).toBe(false);

    const updated = updateSettings({ hideProcessedLines: true });
    expect(updated.hideProcessedLines).toBe(true);

    const reloaded = getSettings();
    expect(reloaded.hideProcessedLines).toBe(true);

    resetSettings();
    const reset = getSettings();
    expect(reset.hideProcessedLines).toBe(false);
  });
});
