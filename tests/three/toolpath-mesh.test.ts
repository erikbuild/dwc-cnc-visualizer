// ABOUTME: Tests for ToolpathMesh — the Three.js geometry builder for toolpath visualization.
// ABOUTME: Tests data flow and state management without requiring WebGL.

import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { ToolpathMesh } from '@/three/ToolpathMesh';
import { DARK_THEME_VALUES } from '@/three/theme';

function makeTestData() {
  // Three line segments: (0,0,0)->(10,0,0), (10,0,0)->(10,10,0), (10,10,0)->(10,10,-5)
  const vertices = new Float32Array([
    0, 0, 0, 10, 0, 0,
    10, 0, 0, 10, 10, 0,
    10, 10, 0, 10, 10, -5,
  ]);
  const frames = new Uint32Array([0, 2, 4]);
  // 6 vertices * 4 RGBA = 24 color values
  const colors = new Float32Array(24).fill(1.0);
  return { vertices, frames, colors };
}

describe('ToolpathMesh', () => {
  let mesh: ToolpathMesh;

  beforeEach(() => {
    mesh = new ToolpathMesh(DARK_THEME_VALUES);
  });

  describe('render', () => {
    it('creates a THREE.Line child in the group', () => {
      const { vertices, frames, colors } = makeTestData();
      const group = mesh.render({ vertices, frames }, colors);
      expect(group.children).toHaveLength(1);
      expect(group.children[0]).toBeInstanceOf(THREE.Line);
    });

    it('sets position buffer attribute', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      const posAttr = mesh.geometry.getAttribute('position');
      expect(posAttr).toBeDefined();
      expect(posAttr.count).toBe(6);
    });

    it('sets color buffer attribute', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      const colorAttr = mesh.geometry.getAttribute('color');
      expect(colorAttr).toBeDefined();
      expect(colorAttr.count).toBe(6);
    });

    it('stores frames array', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      expect(mesh.frames).toBe(frames);
    });

    it('sets isRotaryFile from data', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames, isRotaryFile: true }, colors);
      expect(mesh.isRotaryFile).toBe(true);
    });
  });

  describe('getCurrentLocation', () => {
    it('returns position at current frame', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      const loc = mesh.getCurrentLocation();
      expect(loc.x).toBe(0);
      expect(loc.y).toBe(0);
      expect(loc.z).toBe(0);
    });
  });

  describe('setFrameIndex', () => {
    it('clamps frame index to valid range', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      mesh.setFrameIndex(100);
      expect(mesh.frameIndex).toBe(frames.length - 1);
    });

    it('clamps negative frame index to 0', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      mesh.setFrameIndex(-5);
      expect(mesh.frameIndex).toBe(0);
    });

    it('does nothing with empty frames', () => {
      mesh.render({ vertices: new Float32Array(0), frames: new Uint32Array(0) }, new Float32Array(0));
      mesh.setFrameIndex(5);
      expect(mesh.frameIndex).toBe(0);
    });
  });

  describe('setHideProcessedLines', () => {
    it('stores hide state', () => {
      mesh.hideProcessedLines = false;
      mesh.setHideProcessedLines(true);
      expect(mesh.hideProcessedLines).toBe(true);
    });

    it('resets draw range when hiding disabled', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      mesh.setHideProcessedLines(true);
      mesh.setHideProcessedLines(false);
      const range = mesh.geometry.drawRange;
      expect(range.start).toBe(0);
      expect(range.count).toBe(Infinity);
    });
  });

  describe('unload', () => {
    it('clears the group children', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      expect(mesh.group.children).toHaveLength(1);
      mesh.unload();
      expect(mesh.group.children).toHaveLength(0);
    });

    it('resets frame index', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      mesh.frameIndex = 2;
      mesh.unload();
      expect(mesh.frameIndex).toBe(0);
    });

    it('nullifies vertex and color references', () => {
      const { vertices, frames, colors } = makeTestData();
      mesh.render({ vertices, frames }, colors);
      mesh.unload();
      expect(mesh.vertices).toBeNull();
      expect(mesh.colors).toBeNull();
    });
  });
});
