// ABOUTME: Tests for the byte-offset binary search used for RRF progress tracking.
// ABOUTME: Maps job.filePosition (bytes) to frame indices for toolpath visualization.

import { describe, it, expect } from 'vitest';
import { binarySearchUpperBound } from '@/gcode/byte-offset';

describe('binarySearchUpperBound', () => {
  it('returns 0 for empty array', () => {
    const offsets = new Uint32Array(0);
    expect(binarySearchUpperBound(offsets, 100)).toBe(0);
  });

  it('returns 0 when target is before first element', () => {
    const offsets = new Uint32Array([10, 20, 30]);
    expect(binarySearchUpperBound(offsets, 5)).toBe(0);
  });

  it('returns last index when target is past last element', () => {
    const offsets = new Uint32Array([10, 20, 30]);
    expect(binarySearchUpperBound(offsets, 50)).toBe(2);
  });

  it('returns exact match index', () => {
    const offsets = new Uint32Array([10, 20, 30, 40, 50]);
    expect(binarySearchUpperBound(offsets, 30)).toBe(2);
  });

  it('returns the frame index of the line containing the byte position', () => {
    const offsets = new Uint32Array([0, 15, 30, 45, 60]);
    expect(binarySearchUpperBound(offsets, 20)).toBe(1);
  });

  it('handles single-element array', () => {
    const offsets = new Uint32Array([10]);
    expect(binarySearchUpperBound(offsets, 10)).toBe(0);
    expect(binarySearchUpperBound(offsets, 5)).toBe(0);
    expect(binarySearchUpperBound(offsets, 15)).toBe(0);
  });

  it('handles sequential byte offsets from realistic gcode', () => {
    // Simulates a 5-line gcode file:
    // Line 0 starts at byte 0:  "G0 X10 Y20\n"        (11 bytes)
    // Line 1 starts at byte 11: "G1 X50 Y30 F500\n"   (16 bytes)
    // Line 2 starts at byte 27: "G1 X100 Y0\n"        (11 bytes)
    // Line 3 starts at byte 38: "G0 Z5\n"             (5 bytes)
    // Line 4 starts at byte 43: "M5\n"                (3 bytes)
    const offsets = new Uint32Array([0, 11, 27, 38, 43]);

    expect(binarySearchUpperBound(offsets, 0)).toBe(0);
    expect(binarySearchUpperBound(offsets, 5)).toBe(0);
    expect(binarySearchUpperBound(offsets, 11)).toBe(1);
    expect(binarySearchUpperBound(offsets, 15)).toBe(1);
    expect(binarySearchUpperBound(offsets, 27)).toBe(2);
    expect(binarySearchUpperBound(offsets, 40)).toBe(3);
    expect(binarySearchUpperBound(offsets, 46)).toBe(4);
  });

  it('handles two adjacent elements', () => {
    const offsets = new Uint32Array([0, 100]);
    expect(binarySearchUpperBound(offsets, 0)).toBe(0);
    expect(binarySearchUpperBound(offsets, 50)).toBe(0);
    expect(binarySearchUpperBound(offsets, 100)).toBe(1);
    expect(binarySearchUpperBound(offsets, 200)).toBe(1);
  });
});
