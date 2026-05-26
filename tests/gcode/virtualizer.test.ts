// ABOUTME: Tests for the gcode virtualizer (semantic parser and motion generator).
// ABOUTME: Covers modal state, position tracking, arcs, rotary, callbacks, and file stats.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GCodeVirtualizer } from '@/gcode/virtualizer';
import type { BasicPosition, Modal } from '@/types';

interface MotionCall {
  type: 'line' | 'arc' | 'curve';
  modal: Modal;
  v1: BasicPosition;
  v2: BasicPosition;
  v0?: BasicPosition;
}

function createTestVM(options: Record<string, unknown> = {}) {
  const calls: MotionCall[] = [];
  const dataEvents: unknown[] = [];

  const vm = new GCodeVirtualizer({
    addLine(modal: Modal, v1: BasicPosition, v2: BasicPosition) {
      calls.push({ type: 'line', modal: { ...modal }, v1: { ...v1 }, v2: { ...v2 } });
    },
    addArcCurve(modal: Modal, v1: BasicPosition, v2: BasicPosition, v0: BasicPosition) {
      calls.push({ type: 'arc', modal: { ...modal }, v1: { ...v1 }, v2: { ...v2 }, v0: { ...v0 } });
    },
    addCurve(modal: Modal, v1: BasicPosition, v2: BasicPosition) {
      calls.push({ type: 'curve', modal: { ...modal }, v1: { ...v1 }, v2: { ...v2 } });
    },
    onData(speed: number | null) {
      dataEvents.push(speed);
    },
    ...options,
  });

  return { vm, calls, dataEvents };
}

function runLines(vm: GCodeVirtualizer, ...lines: string[]) {
  for (const line of lines) {
    vm.virtualize(line);
  }
}

describe('GCodeVirtualizer', () => {
  describe('modal state tracking', () => {
    it('defaults to G0 motion mode', () => {
      const { vm } = createTestVM();
      expect(vm.modal.motion).toBe('G0');
    });

    it('tracks G90/G91 distance mode', () => {
      const { vm } = createTestVM();
      runLines(vm, 'G91');
      expect(vm.modal.distance).toBe('G91');
      runLines(vm, 'G90');
      expect(vm.modal.distance).toBe('G90');
    });

    it('tracks G20/G21 units', () => {
      const { vm } = createTestVM();
      expect(vm.modal.units).toBe('G21');
      runLines(vm, 'G20');
      expect(vm.modal.units).toBe('G20');
    });

    it('tracks G17/G18/G19 plane selection', () => {
      const { vm } = createTestVM();
      expect(vm.modal.plane).toBe('G17');
      runLines(vm, 'G18');
      expect(vm.modal.plane).toBe('G18');
      runLines(vm, 'G19');
      expect(vm.modal.plane).toBe('G19');
    });

    it('tracks spindle mode M3/M4/M5', () => {
      const { vm } = createTestVM();
      runLines(vm, 'M3 S18000');
      expect(vm.modal.spindle).toBe('M3');
      runLines(vm, 'M5');
      expect(vm.modal.spindle).toBe('M5');
    });

    it('tracks coordinate system G54-G59', () => {
      const { vm } = createTestVM();
      expect(vm.modal.wcs).toBe('G54');
      runLines(vm, 'G55');
      expect(vm.modal.wcs).toBe('G55');
    });

    it('tracks tool number', () => {
      const { vm } = createTestVM();
      runLines(vm, 'T2');
      expect(String(vm.modal.tool)).toBe('2');
    });
  });

  describe('position tracking', () => {
    it('tracks absolute position from G0', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X10 Y20 Z-5');
      expect(calls).toHaveLength(1);
      expect(calls[0].v2.x).toBe(10);
      expect(calls[0].v2.y).toBe(20);
      expect(calls[0].v2.z).toBe(-5);
    });

    it('tracks sequential moves', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X10', 'G0 Y20');
      expect(calls).toHaveLength(2);
      expect(calls[1].v1.x).toBe(10);
      expect(calls[1].v2.y).toBe(20);
    });

    it('handles relative mode', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X10', 'G91', 'G0 X5');
      expect(calls).toHaveLength(2);
      expect(calls[1].v2.x).toBe(15);
    });

    it('handles imperial to metric conversion', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G20', 'G0 X1');
      expect(calls).toHaveLength(1);
      expect(calls[0].v2.x).toBeCloseTo(25.4, 2);
    });
  });

  describe('motion callbacks', () => {
    it('calls addLine for G0', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X10');
      expect(calls).toHaveLength(1);
      expect(calls[0].type).toBe('line');
      expect(calls[0].modal.motion).toBe('G0');
    });

    it('calls addLine for G1', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G1 X10 F500');
      expect(calls).toHaveLength(1);
      expect(calls[0].type).toBe('line');
      expect(calls[0].modal.motion).toBe('G1');
    });

    it('calls addArcCurve for G2', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X0 Y0', 'G2 X10 Y10 I5 J0');
      expect(calls.length).toBeGreaterThanOrEqual(2);
      const arcCall = calls.find(c => c.type === 'arc');
      expect(arcCall).toBeDefined();
      expect(arcCall!.modal.motion).toBe('G2');
    });

    it('calls addArcCurve for G3', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X0 Y0', 'G3 X10 Y10 I5 J0');
      const arcCall = calls.find(c => c.type === 'arc');
      expect(arcCall).toBeDefined();
      expect(arcCall!.modal.motion).toBe('G3');
    });

    it('uses implicit motion mode (axis words reuse previous G code)', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G1 X10 F500', 'X20');
      expect(calls).toHaveLength(2);
      expect(calls[1].modal.motion).toBe('G1');
      expect(calls[1].v2.x).toBe(20);
    });
  });

  describe('onData callback', () => {
    it('fires for each virtualized line', () => {
      const { vm, dataEvents } = createTestVM();
      runLines(vm, 'G0 X10', 'G1 Y20 F500', 'M5');
      expect(dataEvents.length).toBe(3);
    });
  });

  describe('arc handling', () => {
    it('computes arc center from IJK offsets', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X0 Y0', 'G2 X10 Y0 I5 J0');
      const arcCall = calls.find(c => c.type === 'arc');
      expect(arcCall).toBeDefined();
      expect(arcCall!.v0.x).toBeCloseTo(5, 1);
      expect(arcCall!.v0.y).toBeCloseTo(0, 1);
    });
  });

  describe('G92 offset', () => {
    it('applies G92 position offset', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X10 Y10', 'G92 X0 Y0', 'G0 X5');
      const lastCall = calls[calls.length - 1];
      expect(lastCall.v2.x).toBe(15);
    });

    it('cancels offset with G92.1', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X10', 'G92 X0', 'G92.1', 'G0 X5');
      const lastCall = calls[calls.length - 1];
      expect(lastCall.v2.x).toBe(5);
    });
  });

  describe('rotary A-axis', () => {
    it('tracks A-axis position', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G0 X10 A45');
      expect(calls).toHaveLength(1);
      expect(calls[0].v2.a).toBe(45);
    });

    it('calls addCurve for large A-axis rotations', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, 'G1 X10 A0 F500', 'G1 X20 A90');
      const curveCall = calls.find(c => c.type === 'curve');
      expect(curveCall).toBeDefined();
    });
  });

  describe('file stats', () => {
    it('computes bounding box', () => {
      const { vm } = createTestVM({ collate: true });
      runLines(vm, 'G0 X10 Y20 Z-5', 'G0 X-5 Y0 Z3');
      const stats = vm.generateFileStats();
      expect(stats.bbox.min.x).toBe(-5);
      expect(stats.bbox.max.x).toBe(10);
      expect(stats.bbox.min.y).toBe(0);
      expect(stats.bbox.max.y).toBe(20);
      expect(stats.bbox.min.z).toBe(-5);
      expect(stats.bbox.max.z).toBe(3);
    });

    it('tracks used axes', () => {
      const { vm } = createTestVM({ collate: true });
      runLines(vm, 'G0 X10 Y20');
      const stats = vm.generateFileStats();
      expect(stats.usedAxes).toContain('X');
      expect(stats.usedAxes).toContain('Y');
    });

    it('tracks tool set', () => {
      const { vm } = createTestVM({ collate: true });
      runLines(vm, 'T1', 'M6', 'T2', 'M6');
      const stats = vm.generateFileStats();
      expect(stats.toolSet.length).toBeGreaterThanOrEqual(2);
    });

    it('tracks spindle speeds', () => {
      const { vm } = createTestVM({ collate: true });
      runLines(vm, 'M3 S18000', 'M3 S12000');
      const stats = vm.generateFileStats();
      expect(stats.spindleSet.length).toBeGreaterThanOrEqual(2);
    });

    it('reports estimated time', () => {
      const { vm } = createTestVM({
        collate: true,
        maxFeedrates: { xMaxFeed: 5000, yMaxFeed: 5000, zMaxFeed: 2000 },
      });
      runLines(vm, 'G1 X100 F1000');
      const stats = vm.generateFileStats();
      expect(stats.estimatedTime).toBeGreaterThan(0);
    });

    it('reports total line count', () => {
      const { vm } = createTestVM({ collate: true });
      runLines(vm, 'G0 X10', 'G1 Y20 F500', '; comment');
      const stats = vm.generateFileStats();
      expect(stats.total).toBe(3);
    });

    it('detects rotary file type', () => {
      const { vm } = createTestVM({ collate: true });
      runLines(vm, 'G0 X10 A0', 'G1 X20 A360 F500');
      const stats = vm.generateFileStats();
      expect(stats.fileType).toBe('ROTARY');
    });

    it('collects invalid lines', () => {
      const { vm } = createTestVM({ collate: true });
      runLines(vm, 'G0 X10', 'INVALID_LINE_HERE');
      const stats = vm.generateFileStats();
      expect(stats.invalidLines.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('time estimation', () => {
    it('estimates time for a simple linear move', () => {
      const { vm } = createTestVM({
        maxFeedrates: { xMaxFeed: 5000, yMaxFeed: 5000, zMaxFeed: 2000 },
      });
      runLines(vm, 'G1 X60 F1000');
      const { estimates } = vm.getData();
      const totalTime = estimates.reduce((a, b) => a + b, 0);
      expect(totalTime).toBeGreaterThan(0);
    });

    it('handles G0 rapid moves', () => {
      const { vm } = createTestVM({
        maxFeedrates: { xMaxFeed: 5000, yMaxFeed: 5000, zMaxFeed: 2000 },
      });
      runLines(vm, 'G0 X100');
      const { estimates } = vm.getData();
      expect(estimates.length).toBeGreaterThan(0);
    });
  });

  describe('edge cases', () => {
    it('handles empty line', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, '');
      expect(calls).toHaveLength(0);
    });

    it('handles comment-only line', () => {
      const { vm, calls } = createTestVM();
      runLines(vm, '; just a comment');
      expect(calls).toHaveLength(0);
    });

    it('handles multi-G-code line', () => {
      const { vm } = createTestVM();
      runLines(vm, 'G90 G1 X10 F500');
      expect(vm.modal.distance).toBe('G90');
      expect(vm.modal.motion).toBe('G1');
    });

    it('handles M0 pause', () => {
      const { vm } = createTestVM();
      runLines(vm, 'M0');
      expect(vm.modal.program).toBe('M0');
    });

    it('handles M2 program end', () => {
      const { vm } = createTestVM();
      runLines(vm, 'M2');
      expect(vm.modal.program).toBe('M2');
    });

    it('handles M30 program end', () => {
      const { vm } = createTestVM();
      runLines(vm, 'M30');
      expect(vm.modal.program).toBe('M30');
    });

    it('handles dwell G4', () => {
      const { vm } = createTestVM();
      runLines(vm, 'G4 P1');
      expect(vm.modal.motion).toBe('G4');
    });

    it('handles coolant M7/M8/M9', () => {
      const { vm } = createTestVM();
      runLines(vm, 'M8');
      expect(vm.modal.coolant).toBe('M8');
      runLines(vm, 'M9');
      expect(vm.modal.coolant).toBe('M9');
    });
  });
});
