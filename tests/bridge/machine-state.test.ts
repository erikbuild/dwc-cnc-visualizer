// ABOUTME: Tests for the Vuex-to-renderer bridge.
// ABOUTME: Verifies position updates and job progress drive the renderer correctly.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createMachineStateBridge } from '@/bridge/machine-state';

function createMockStore() {
  const watchers: Array<{ getter: (state: any) => any; callback: (val: any) => void }> = [];
  const state = {
    machine: {
      model: {
        move: {
          axes: [
            { letter: 'X', machinePosition: 0 },
            { letter: 'Y', machinePosition: 0 },
            { letter: 'Z', machinePosition: 0 },
          ],
        },
        job: {
          filePosition: 0,
          file: { fileName: null },
        },
      },
    },
  };

  return {
    state,
    watch(getter: (state: any) => any, callback: (val: any) => void, _options?: any) {
      watchers.push({ getter, callback });
      return () => {
        const idx = watchers.findIndex((w) => w.callback === callback);
        if (idx >= 0) watchers.splice(idx, 1);
      };
    },
    triggerWatchers() {
      for (const w of watchers) {
        w.callback(w.getter(state));
      }
    },
    _watchers: watchers,
  };
}

function createMockRenderer() {
  return {
    updatePointerPosition: vi.fn(),
    setFrameIndex: vi.fn(),
    hidePointer: vi.fn(),
  };
}

describe('createMachineStateBridge', () => {
  let store: ReturnType<typeof createMockStore>;
  let renderer: ReturnType<typeof createMockRenderer>;

  beforeEach(() => {
    store = createMockStore();
    renderer = createMockRenderer();
  });

  it('creates a bridge with setByteOffsets and unsubscribe', () => {
    const bridge = createMachineStateBridge(store as any, renderer as any);
    expect(bridge.setByteOffsets).toBeTypeOf('function');
    expect(bridge.unsubscribe).toBeTypeOf('function');
    bridge.unsubscribe();
  });

  it('registers watchers on the store', () => {
    const bridge = createMachineStateBridge(store as any, renderer as any);
    expect(store._watchers.length).toBe(3);
    bridge.unsubscribe();
  });

  it('forwards axis positions to renderer', () => {
    const bridge = createMachineStateBridge(store as any, renderer as any);
    store.state.machine.model.move.axes[0].machinePosition = 10;
    store.state.machine.model.move.axes[1].machinePosition = 20;
    store.state.machine.model.move.axes[2].machinePosition = -5;
    store.triggerWatchers();
    expect(renderer.updatePointerPosition).toHaveBeenCalledWith(10, 20, -5);
    bridge.unsubscribe();
  });

  it('maps filePosition to frame index via byte offsets', () => {
    const bridge = createMachineStateBridge(store as any, renderer as any);
    bridge.setByteOffsets(new Uint32Array([0, 10, 20, 30]));
    store.state.machine.model.job.filePosition = 15;
    store.triggerWatchers();
    expect(renderer.setFrameIndex).toHaveBeenCalledWith(1);
    bridge.unsubscribe();
  });

  it('does not call setFrameIndex without byte offsets', () => {
    const bridge = createMachineStateBridge(store as any, renderer as any);
    store.state.machine.model.job.filePosition = 15;
    store.triggerWatchers();
    expect(renderer.setFrameIndex).not.toHaveBeenCalled();
    bridge.unsubscribe();
  });

  it('unsubscribe removes all watchers', () => {
    const bridge = createMachineStateBridge(store as any, renderer as any);
    expect(store._watchers.length).toBe(3);
    bridge.unsubscribe();
    expect(store._watchers.length).toBe(0);
  });
});
