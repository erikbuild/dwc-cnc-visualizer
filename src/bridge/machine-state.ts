// ABOUTME: Bridges DWC's Vuex store to the Three.js renderer for live updates.
// ABOUTME: Watches axis positions and job progress, drives pointer and frame tracking.

import { binarySearchUpperBound } from '../gcode/byte-offset';
import type { ToolpathRenderer } from '../three/ToolpathRenderer';

export interface MachineStateBridge {
  setByteOffsets(offsets: Uint32Array): void;
  unsubscribe(): void;
}

export function createMachineStateBridge(
  store: any,
  renderer: ToolpathRenderer,
): MachineStateBridge {
  let byteOffsets: Uint32Array | null = null;
  const unwatchers: Array<() => void> = [];

  const positionWatcher = store.watch(
    (state: any) => state.machine?.model?.move?.axes,
    (axes: any[]) => {
      if (!axes || axes.length === 0) return;

      const x = axes.find((a: any) => a.letter === 'X');
      const y = axes.find((a: any) => a.letter === 'Y');
      const z = axes.find((a: any) => a.letter === 'Z');

      if (x && y && z) {
        renderer.updatePointerPosition(
          x.machinePosition ?? 0,
          y.machinePosition ?? 0,
          z.machinePosition ?? 0,
        );
      }
    },
    { deep: true },
  );
  unwatchers.push(positionWatcher);

  const progressWatcher = store.watch(
    (state: any) => state.machine?.model?.job?.filePosition,
    (filePosition: number | null) => {
      if (filePosition == null || !byteOffsets || byteOffsets.length === 0) return;
      const frameIndex = binarySearchUpperBound(byteOffsets, filePosition);
      renderer.setFrameIndex(frameIndex);
    },
  );
  unwatchers.push(progressWatcher);

  const jobWatcher = store.watch(
    (state: any) => state.machine?.model?.job?.file?.fileName,
    (fileName: string | null) => {
      if (!fileName) {
        renderer.hidePointer();
      }
    },
  );
  unwatchers.push(jobWatcher);

  return {
    setByteOffsets(offsets: Uint32Array) {
      byteOffsets = offsets;
    },
    unsubscribe() {
      for (const unwatch of unwatchers) {
        unwatch();
      }
      unwatchers.length = 0;
    },
  };
}
