// ABOUTME: Three.js BufferGeometry mesh for the toolpath visualization.
// ABOUTME: Ported from gSender's GCodeVisualizer.js (GPL-3.0, Sienci Labs).

import * as THREE from 'three';
import { CUTTING_PART, PLANNED_PART, SECONDARY_COLOR } from './theme';

const STATES = {
  START: 0,
  RUNNING: 1,
  DONE: 2,
};

export class ToolpathMesh {
  group: THREE.Object3D;
  geometry: THREE.BufferGeometry;
  theme: Map<string, string>;
  vertices: THREE.BufferAttribute | null;
  colors: Float32Array | null;
  originalColors: Float32Array | null;
  frames: Uint32Array;
  frameIndex: number;
  oldFrameIndex: number | null;
  plannedColorArray: number[];
  plannedV1: number | null | undefined;
  plannedState: number;
  frameDifferences: (number | null)[];
  oldV1s: (number | null)[];
  countdown: number;
  isRotaryFile: boolean;
  hideProcessedLines: boolean;

  constructor(theme: Map<string, string>) {
    this.group = new THREE.Object3D();
    this.geometry = new THREE.BufferGeometry();
    this.theme = theme;
    this.vertices = null;
    this.colors = null;
    this.originalColors = null;
    this.frames = new Uint32Array(0);
    this.frameIndex = 0;
    this.oldFrameIndex = null;
    this.plannedColorArray = [];
    this.plannedV1 = null;
    this.plannedState = STATES.START;
    this.frameDifferences = Array(16).fill(null);
    this.oldV1s = Array(16).fill(null);
    this.countdown = 16;
    this.isRotaryFile = false;
    this.hideProcessedLines = false;
  }

  render(data: { vertices: Float32Array; frames: Uint32Array; isRotaryFile?: boolean }, colorArray: Float32Array): THREE.Object3D {
    this.vertices = new THREE.BufferAttribute(data.vertices, 3);
    this.frames = data.frames;
    this.isRotaryFile = data.isRotaryFile ?? false;
    this.colors = colorArray;
    this.originalColors = null;
    const defaultColor = new THREE.Color(this.theme.get(CUTTING_PART));
    this.countdown = 16;
    this.frameDifferences = Array(16).fill(null);
    this.oldV1s = Array(16).fill(null);

    this.geometry.setAttribute('position', this.vertices);
    this.geometry.setAttribute(
      'color',
      new THREE.BufferAttribute(colorArray, 4),
    );

    const material = new THREE.LineBasicMaterial({
      color: defaultColor,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
    });

    const workpiece = new THREE.Line(this.geometry, material);
    workpiece.name = 'workpiece';
    this.group.add(workpiece);

    return this.group;
  }

  _ensureOriginalColorsSnapshot(): void {
    if (this.originalColors) {
      return;
    }
    const workpiece = this.group.children[0] as THREE.Line | undefined;
    const colorAttr = workpiece?.geometry?.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (!colorAttr || !colorAttr.array) {
      return;
    }
    this.originalColors = new Float32Array(colorAttr.array);
  }

  setFrameIndex(frameIndex: number): void {
    if (this.frames.length === 0) {
      return;
    }
    const plannedColor = new THREE.Color(this.theme.get(PLANNED_PART));
    const defaultColorArray = [...plannedColor.toArray(), 1];

    frameIndex = Math.min(frameIndex, this.frames.length - 1);
    frameIndex = Math.max(frameIndex, 0);

    const v1 = this.frames[this.frameIndex];
    const v2 = this.frames[frameIndex];

    if (v1 < v2) {
      if (this.isRotaryFile) {
        this._ensureOriginalColorsSnapshot();
        this.countdown -= 1;
        this.frameDifferences.shift();
        this.frameDifferences.push(v2 - v1);
        this.oldV1s.shift();
        this.oldV1s.push(v1);

        const workpiece = this.group.children[0] as THREE.Line;
        const offsetIndex = (this.oldV1s[0] as number) * 4;
        const bufferOffsetIndex = v1 * 4;
        const colorAttr = workpiece.geometry.getAttribute('color') as THREE.BufferAttribute;

        if (this.hideProcessedLines && (this.oldV1s[0] as number) > 0) {
          this._hideProcessedVertices(this.oldV1s[0] as number);
        }

        const opacity = 0.3;
        const cuttingColor = new THREE.Color(this.theme.get(CUTTING_PART));
        const greyColorArray = [...cuttingColor.toArray(), opacity];
        const defaultBufferColorArray = [...plannedColor.toArray(), 1];
        const placeHolderColorArray = [...plannedColor.toArray(), 1];

        let placeHolderLength = 0;
        this.frameDifferences.forEach((num, i) => {
          if (i === 0 || i === this.frameDifferences.length - 1) {
            return;
          }
          placeHolderLength += num as number;
        });

        const colorArray = Array.from(
          { length: this.frameDifferences[0] as number },
          () => greyColorArray,
        ).flat();
        const bufferColorArray = Array.from(
          { length: v2 - v1 },
          () => defaultBufferColorArray,
        ).flat();
        const placeHolderArray = Array.from(
          { length: placeHolderLength },
          () => placeHolderColorArray,
        ).flat();

        if (this.countdown <= 0) {
          colorAttr.set(
            [...colorArray, ...placeHolderArray, ...bufferColorArray],
            offsetIndex,
          );
          colorAttr.addUpdateRange({
            start: offsetIndex,
            count: colorArray.length + placeHolderArray.length + bufferColorArray.length,
          });
        } else {
          colorAttr.set([...bufferColorArray], bufferOffsetIndex);
          colorAttr.addUpdateRange({
            start: bufferOffsetIndex,
            count: bufferColorArray.length,
          });
        }
        colorAttr.needsUpdate = true;
      } else {
        if (v1 > 0) {
          const colorArray = Array.from(
            { length: v2 - v1 },
            () => defaultColorArray,
          ).flat();
          this.plannedColorArray = colorArray;
        }
        this.plannedV1 = this.frames[this.frameIndex - 1];
      }
    }

    if (v2 < v1) {
      this.oldFrameIndex = null;
      this.plannedColorArray = [];
      this.plannedV1 = null;
      this.plannedState = STATES.START;
      this.frameDifferences = Array(16).fill(-1);
      this.oldV1s = Array(16).fill(-1);
      this.countdown = 16;

      const workpiece = this.group.children[0] as THREE.Line;
      const sourceColors = this.originalColors || this.colors;
      if (!sourceColors) {
        this.frameIndex = frameIndex;
        return;
      }
      for (let i = v2; i < v1; ++i) {
        const offsetIndex = i * 4;
        workpiece.geometry.attributes.color.set(
          [...sourceColors.slice(offsetIndex, offsetIndex + 4)],
          offsetIndex,
        );
      }
      (workpiece.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }

    this.frameIndex = frameIndex;
  }

  greyOutLines(currentLineRunning: number): void {
    currentLineRunning = Math.min(currentLineRunning, this.frames.length - 1);
    currentLineRunning = Math.max(currentLineRunning, 0);
    const v1FrameIndex = currentLineRunning - 2 >= 0 ? currentLineRunning - 2 : 0;
    const v2FrameIndex = currentLineRunning - 2 >= 0 ? currentLineRunning - 1 : 0;
    const v1 = this.frames[
      this.plannedV1 === undefined ? 0 : this.oldFrameIndex || v1FrameIndex
    ];
    const v2 = this.frames[v2FrameIndex];

    if (this.hideProcessedLines && v2 > 0) {
      this._hideProcessedVertices(v2);
    }

    if (v1 < v2 && !this.isRotaryFile) {
      this._ensureOriginalColorsSnapshot();
      const workpiece = this.group.children[0] as THREE.Line;
      const colorAttr = workpiece.geometry.getAttribute('color') as THREE.BufferAttribute;
      const offsetIndex = v1 * 4;
      const opacity = 0.3;
      const runColor = new THREE.Color(SECONDARY_COLOR);
      const greyArray = [...runColor.toArray(), opacity];
      const yellowColor = new THREE.Color(this.theme.get(PLANNED_PART));
      const yellowArray = [...yellowColor.toArray(), 1];
      const runColorArray = Array.from({ length: v2 - v1 }, () => greyArray).flat();
      const bufferColorArray = Array.from(
        { length: (this.plannedV1 as number) - this.frames[v2FrameIndex + 1] },
        () => yellowArray,
      ).flat();

      let isOverflowing = false;
      let lengthLeft: number | null = null;
      if (this.plannedColorArray) {
        lengthLeft = this.frames[this.frames.length - 1] - v1;
        isOverflowing =
          runColorArray.length / 4 +
            bufferColorArray.length / 4 +
            this.plannedColorArray.length / 4 >
          lengthLeft;
      }

      let updateCount = 0;
      if (
        this.plannedState !== STATES.DONE &&
        (isOverflowing || this.frameIndex === this.frames.length - 1)
      ) {
        const newBufferColorArray = Array.from(
          { length: this.frames[this.frames.length - 1] - this.frames[v1FrameIndex + 1] },
          () => yellowArray,
        ).flat();
        colorAttr.set([...runColorArray, ...newBufferColorArray], offsetIndex);
        updateCount = runColorArray.length + newBufferColorArray.length;
        this.plannedState = STATES.DONE;
      } else if (this.plannedState === STATES.START) {
        const plannedColor = new THREE.Color(this.theme.get(PLANNED_PART));
        const defaultColorArray = [...plannedColor.toArray(), 1];
        const colorArray = Array.from(
          { length: this.frameIndex - v2FrameIndex + 1 },
          () => defaultColorArray,
        ).flat();
        colorAttr.set([...runColorArray, ...colorArray], offsetIndex);
        updateCount = runColorArray.length + colorArray.length;
        this.plannedState = STATES.RUNNING;
      } else if (this.plannedState === STATES.DONE) {
        colorAttr.set(runColorArray, offsetIndex);
        updateCount = runColorArray.length;
      } else {
        colorAttr.set(
          [...runColorArray, ...bufferColorArray, ...this.plannedColorArray],
          offsetIndex,
        );
        updateCount = runColorArray.length + bufferColorArray.length + this.plannedColorArray.length;
      }
      colorAttr.addUpdateRange({ start: offsetIndex, count: updateCount });
      colorAttr.needsUpdate = true;
    }

    this.oldFrameIndex = v2FrameIndex;
  }

  _hideProcessedVertices(vertexIndex: number): void {
    const workpiece = this.group.children[0] as THREE.Line | undefined;
    if (!workpiece) return;

    const totalVertices = this.vertices!.count;
    const remainingCount = totalVertices - vertexIndex;

    if (remainingCount > 0) {
      this.geometry.setDrawRange(vertexIndex, remainingCount);
    }
  }

  setHideProcessedLines(hide: boolean): void {
    this.hideProcessedLines = hide;

    if (!hide) {
      const workpiece = this.group.children[0] as THREE.Line | undefined;
      if (workpiece && this.geometry) {
        this.geometry.setDrawRange(0, Infinity);
      }
    }
  }

  getCurrentLocation(): { x: number; y: number; z: number } {
    const offset = this.frames[this.frameIndex] * 3;
    return {
      x: this.vertices!.array[offset],
      y: this.vertices!.array[offset + 1],
      z: this.vertices!.array[offset + 2],
    };
  }

  unload(): void {
    this.geometry.dispose();
    this.group.clear();

    this.group = new THREE.Object3D();
    this.geometry = new THREE.BufferGeometry();
    this.vertices = null;
    this.colors = null;
    this.originalColors = null;
    this.frames = new Uint32Array(0);
    this.frameIndex = 0;
    this.oldFrameIndex = null;
    this.plannedColorArray = [];
    this.plannedV1 = null;
    this.plannedState = STATES.START;
    this.frameDifferences = Array(16).fill(null);
    this.oldV1s = Array(16).fill(null);
    this.countdown = 16;
  }

  getHull(): ArrayLike<number> {
    const vertices = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    return vertices.array;
  }
}

export default ToolpathMesh;
