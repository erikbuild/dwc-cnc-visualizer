// ABOUTME: Tests for the gcode worker processing pipeline.
// ABOUTME: Verifies vertex generation, frame tracking, coloring, and byte-offset output.

import { describe, it, expect } from 'vitest';
import { processGCode, type ProcessResult } from '@/gcode/process';
import { DARK_THEME_VALUES, G0_PART, G1_PART } from '@/three/theme';

function process(content: string, options: Record<string, unknown> = {}): ProcessResult {
  return processGCode({
    content,
    theme: DARK_THEME_VALUES,
    ...options,
  });
}

describe('processGCode', () => {
  describe('basic output structure', () => {
    it('returns all required typed arrays', () => {
      const result = process('G0 X10\nG1 X20 F500\n');
      expect(result.vertices).toBeInstanceOf(Float32Array);
      expect(result.frames).toBeInstanceOf(Uint32Array);
      expect(result.colors).toBeInstanceOf(Float32Array);
      expect(result.byteOffsets).toBeInstanceOf(Uint32Array);
    });

    it('returns file info with bbox and stats', () => {
      const result = process('G0 X10 Y20\nG1 X50 Y30 F500\n');
      expect(result.info).toBeDefined();
      expect(result.info.bbox).toBeDefined();
      expect(result.info.bbox.max.x).toBe(50);
      expect(result.info.bbox.max.y).toBe(30);
    });

    it('returns empty arrays for empty input', () => {
      const result = process('');
      expect(result.vertices.length).toBe(0);
      expect(result.frames.length).toBeGreaterThanOrEqual(0);
    });

    it('returns empty arrays for comment-only input', () => {
      const result = process('; just a comment\n; another one\n');
      expect(result.vertices.length).toBe(0);
    });
  });

  describe('vertex generation', () => {
    it('generates vertices for G0 move', () => {
      const result = process('G0 X10 Y20 Z-5\n');
      expect(result.vertices.length).toBeGreaterThan(0);
      expect(result.vertices.length % 3).toBe(0);
    });

    it('generates vertices for G1 move', () => {
      const result = process('G1 X10 Y20 F500\n');
      expect(result.vertices.length).toBeGreaterThan(0);
    });

    it('generates line segments (pairs of vertices)', () => {
      const result = process('G0 X10\n');
      // Each line segment = 2 vertices * 3 components = 6 floats
      expect(result.vertices.length).toBe(6);
    });

    it('generates arc vertices for G2', () => {
      const result = process('G0 X0 Y0\nG2 X10 Y0 I5 J0\n');
      // Arc generates multiple tessellated segments
      expect(result.vertices.length).toBeGreaterThan(6);
    });

    it('generates arc vertices for G3', () => {
      const result = process('G0 X0 Y0\nG3 X10 Y0 I5 J0\n');
      expect(result.vertices.length).toBeGreaterThan(6);
    });
  });

  describe('frame tracking', () => {
    it('generates one frame entry per gcode line with motion', () => {
      const result = process('G0 X10\nG1 X20 F500\nG1 X30\n');
      expect(result.frames.length).toBe(3);
    });

    it('frame values are ascending vertex indices', () => {
      const result = process('G0 X10\nG1 X20 F500\nG1 X30\n');
      for (let i = 1; i < result.frames.length; i++) {
        expect(result.frames[i]).toBeGreaterThanOrEqual(result.frames[i - 1]);
      }
    });
  });

  describe('color generation', () => {
    it('generates RGBA color per vertex (4 components)', () => {
      const result = process('G0 X10\nG1 X20 F500\n');
      // vertices = N * 3 components, colors = N * 4 components
      const vertexCount = result.vertices.length / 3;
      expect(result.colors.length).toBe(vertexCount * 4);
    });

    it('G0 rapids have reduced opacity', () => {
      const result = process('G0 X10\n');
      // G0 vertices get opacity 0.5 (the 4th component of each RGBA)
      // First vertex RGBA starts at index 0: [R, G, B, A]
      expect(result.colors[3]).toBeCloseTo(0.5, 1);
    });

    it('G1 feed moves have full opacity', () => {
      const result = process('G0 X0\nG1 X10 F500\n');
      // G1 vertices start after G0 vertices
      const g0VertexCount = 2; // one line segment = 2 vertices
      const g1AlphaIndex = g0VertexCount * 4 + 3;
      expect(result.colors[g1AlphaIndex]).toBeCloseTo(1.0, 1);
    });
  });

  describe('byte-offset tracking', () => {
    it('generates byte offsets parallel to frames', () => {
      const result = process('G0 X10\nG1 X20 F500\n');
      expect(result.byteOffsets.length).toBe(result.frames.length);
    });

    it('byte offsets match line start positions', () => {
      const content = 'G0 X10\nG1 X20 F500\nG1 X30\n';
      const result = process(content);
      // Line 0 starts at byte 0
      expect(result.byteOffsets[0]).toBe(0);
      // Line 1 starts at byte 7 ("G0 X10\n" = 7 bytes)
      expect(result.byteOffsets[1]).toBe(7);
      // Line 2 starts at byte 19 ("G0 X10\n" + "G1 X20 F500\n" = 7 + 12 = 19 bytes)
      expect(result.byteOffsets[2]).toBe(19);
    });

    it('byte offsets are monotonically increasing', () => {
      const result = process('G0 X10\nG1 X20 F500\nG1 X30\nG0 Z5\n');
      for (let i = 1; i < result.byteOffsets.length; i++) {
        expect(result.byteOffsets[i]).toBeGreaterThan(result.byteOffsets[i - 1]);
      }
    });
  });

  describe('tool change coloring', () => {
    it('records tool changes in file info', () => {
      const result = process('T1\nM6\nG1 X10 F500\nT2\nM6\nG1 X20\n');
      expect(result.info.toolchanges.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('rotary support', () => {
    it('handles A-axis moves', () => {
      const result = process('G0 X10 A0\nG1 X20 A90 F500\n');
      expect(result.vertices.length).toBeGreaterThan(0);
    });

    it('detects rotary file type', () => {
      const result = process('G0 X10 A0\nG1 X20 A360 F500\n');
      expect(result.info.fileType).toBe('ROTARY');
    });
  });

  describe('progress reporting', () => {
    it('invokes progress callback', () => {
      const progresses: number[] = [];
      const content = Array.from({ length: 200 }, (_, i) =>
        `G1 X${i} F500`
      ).join('\n');
      process(content, {
        onProgress: (p: number) => progresses.push(p),
      });
      expect(progresses.length).toBeGreaterThan(0);
      expect(progresses[progresses.length - 1]).toBeGreaterThanOrEqual(99);
    });
  });
});
