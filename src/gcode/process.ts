// ABOUTME: Core gcode-to-geometry processing pipeline — produces typed arrays for Three.js.
// ABOUTME: Ported from gSender's Visualize.worker.ts (GPL-3.0, Sienci Labs).

import * as THREE from 'three';
import { ArcCurve } from 'three';

import { GCodeVirtualizer, rotateAxis } from './virtualizer';
import type { BasicPosition, FileStats } from '../types';
import {
  G0_PART,
  G1_PART,
  G2_PART,
  G3_PART,
  BACKGROUND_PART,
  TOOLPATH_COLOR_HEXES,
} from '../three/theme';

const toolpathColors = TOOLPATH_COLOR_HEXES.map((hex) => new THREE.Color(hex));

const getComplementaryColour = (tcCounter: number): number => {
  const len = toolpathColors.length;
  if (len === 0) return 0;
  return ((tcCounter % len) + len) % len;
};

// Patterns for cylinder diameter in NC/comment headers (e.g. DeskProto "(Cylinder Dia: 64.38)")
const ROTARY_DIAMETER_PATTERNS = [
  /Cylinder\s*Dia\s*:\s*([0-9.+-]+)/i,
  /Cylinder\s*Dia(?:meter)?\s*[=:]\s*([0-9]+[.,][0-9]+|[0-9]+)/i,
  /(?:Cylinder\s+)?Dia(?:meter)?\s*[=:]\s*([0-9]+[.,][0-9]+|[0-9]+)/i,
  /\(.*?Cylinder\s*Dia(?:meter)?\s*[=:]\s*([0-9]+[.,][0-9]+|[0-9]+)/i,
];

type RotaryMetadata = {
  radius: number | null;
  hasYAxisMoves: boolean;
};

const parseRotaryMetadata = (raw: string): RotaryMetadata => {
  let diameter = Number.NaN;
  for (const re of ROTARY_DIAMETER_PATTERNS) {
    const diameterMatch = raw.match(re);
    const numStr = diameterMatch?.[1];
    if (numStr) {
      diameter = Number(numStr.replace(',', '.'));
      if (Number.isFinite(diameter) && diameter > 0) break;
    }
  }

  const radius =
    Number.isFinite(diameter) && diameter > 0 ? diameter / 2 : null;

  // Single-pass scan for Y-axis moves — avoids .split() which allocates a full line array
  let hasYAxisMoves = false;
  let inParenComment = false;
  for (let i = 0; i < raw.length && !hasYAxisMoves; i++) {
    const ch = raw.charCodeAt(i);
    if (ch === 40) { inParenComment = true; continue; }   // '('
    if (ch === 41) { inParenComment = false; continue; }  // ')'
    if (ch === 59) {                                       // ';'
      while (i < raw.length && raw.charCodeAt(i) !== 10) i++;
      continue;
    }
    if (inParenComment) continue;
    if (ch === 89 || ch === 121) {  // 'Y' or 'y'
      const next = raw.charCodeAt(i + 1);
      if ((next >= 48 && next <= 57) || next === 43 || next === 45) {
        hasYAxisMoves = true;
      }
    }
  }

  return { radius, hasYAxisMoves };
};

type GrowableFloat32Buffer = {
  data: Float32Array;
  length: number;
};

type GrowableUint32Buffer = {
  data: Uint32Array;
  length: number;
};

const growCapacity = (current: number, required: number): number => {
  let next = current > 0 ? current : 1;
  while (next < required) {
    next *= 2;
  }
  return next;
};

const ensureFloat32Capacity = (
  buffer: GrowableFloat32Buffer,
  additional: number,
): void => {
  const required = buffer.length + additional;
  if (required <= buffer.data.length) {
    return;
  }
  const next = new Float32Array(growCapacity(buffer.data.length, required));
  next.set(buffer.data.subarray(0, buffer.length));
  buffer.data = next;
};

const ensureUint32Capacity = (
  buffer: GrowableUint32Buffer,
  additional: number,
): void => {
  const required = buffer.length + additional;
  if (required <= buffer.data.length) {
    return;
  }
  const next = new Uint32Array(growCapacity(buffer.data.length, required));
  next.set(buffer.data.subarray(0, buffer.length));
  buffer.data = next;
};

const pushFloat32_3 = (
  buffer: GrowableFloat32Buffer,
  x: number,
  y: number,
  z: number,
): void => {
  ensureFloat32Capacity(buffer, 3);
  const i = buffer.length;
  buffer.data[i] = x;
  buffer.data[i + 1] = y;
  buffer.data[i + 2] = z;
  buffer.length = i + 3;
};

const pushFloat32_6 = (
  buffer: GrowableFloat32Buffer,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
): void => {
  ensureFloat32Capacity(buffer, 6);
  const i = buffer.length;
  buffer.data[i] = x1;
  buffer.data[i + 1] = y1;
  buffer.data[i + 2] = z1;
  buffer.data[i + 3] = x2;
  buffer.data[i + 4] = y2;
  buffer.data[i + 5] = z2;
  buffer.length = i + 6;
};

const pushFloat32_4Repeat = (
  buffer: GrowableFloat32Buffer,
  a: number,
  b: number,
  c: number,
  d: number,
  repeat: number,
): void => {
  if (repeat <= 0) {
    return;
  }
  ensureFloat32Capacity(buffer, repeat * 4);
  let i = buffer.length;
  for (let n = 0; n < repeat; n++) {
    buffer.data[i] = a;
    buffer.data[i + 1] = b;
    buffer.data[i + 2] = c;
    buffer.data[i + 3] = d;
    i += 4;
  }
  buffer.length = i;
};

const pushUint32_1 = (buffer: GrowableUint32Buffer, value: number): void => {
  ensureUint32Capacity(buffer, 1);
  buffer.data[buffer.length] = value;
  buffer.length += 1;
};

const pushFloat32_1 = (buffer: GrowableFloat32Buffer, value: number): void => {
  ensureFloat32Capacity(buffer, 1);
  buffer.data[buffer.length] = value;
  buffer.length += 1;
};

const toUsedFloat32View = (buffer: GrowableFloat32Buffer): Float32Array =>
  buffer.data.subarray(0, buffer.length);

const toUsedUint32View = (buffer: GrowableUint32Buffer): Uint32Array =>
  buffer.data.subarray(0, buffer.length);

const toCompactFloat32Array = (view: Float32Array): Float32Array => {
  const fullLength = view.buffer.byteLength / Float32Array.BYTES_PER_ELEMENT;
  if (view.byteOffset === 0 && view.length === fullLength) {
    return view;
  }
  return new Float32Array(view);
};

const toCompactUint32Array = (view: Uint32Array): Uint32Array => {
  const fullLength = view.buffer.byteLength / Uint32Array.BYTES_PER_ELEMENT;
  if (view.byteOffset === 0 && view.length === fullLength) {
    return view;
  }
  return new Uint32Array(view);
};

interface Modal {
  motion: string;
  plane?: string;
  units?: string;
  tool?: number;
}

export interface ProcessInput {
  content: string;
  theme?: Map<string, string>;
  accelerations?: {
    xAccel?: number;
    yAccel?: number;
    zAccel?: number;
    aAccel?: number;
  };
  maxFeedrates?: {
    xMaxFeed?: number;
    yMaxFeed?: number;
    zMaxFeed?: number;
    aMaxFeed?: number;
  };
  atcEnabled?: boolean;
  rotaryDiameterOffsetEnabled?: boolean;
  onProgress?: (progress: number) => void;
}

export interface ProcessResult {
  vertices: Float32Array;
  frames: Uint32Array;
  colors: Float32Array;
  byteOffsets: Uint32Array;
  info: FileStats;
}

export function processGCode(input: ProcessInput): ProcessResult {
  const {
    content,
    accelerations,
    maxFeedrates,
    atcEnabled,
    rotaryDiameterOffsetEnabled = true,
    theme,
    onProgress,
  } = input;

  const { radius: rotaryRadius, hasYAxisMoves } = parseRotaryMetadata(content);

  const shouldOffsetRotaryRadius =
    rotaryDiameterOffsetEnabled && rotaryRadius !== null && !hasYAxisMoves;
  const applyRotaryRadiusOffset = (value: number): number =>
    shouldOffsetRotaryRadius ? value + (rotaryRadius as number) : value;

  const vertices: GrowableFloat32Buffer = {
    data: new Float32Array(4096),
    length: 0,
  };
  const colorValues: GrowableFloat32Buffer = {
    data: new Float32Array(4096),
    length: 0,
  };
  let colorVertexCount = 0;
  let tcCounter = 1;
  let lastToolchangeColorIndex = -1;
  const frames: GrowableUint32Buffer = {
    data: new Uint32Array(2048),
    length: 0,
  };
  const byteOffsets: GrowableUint32Buffer = {
    data: new Uint32Array(2048),
    length: 0,
  };
  let currentTool = 0;
  const toolchanges: number[] = [];
  const shouldBuildColors = Boolean(theme);

  const asRgb = (color: THREE.Color): [number, number, number] => [
    color.r,
    color.g,
    color.b,
  ];
  const motionColor = {
    G0: asRgb(new THREE.Color(theme?.get(G0_PART) ?? '#FFF')),
    G1: asRgb(new THREE.Color(theme?.get(G1_PART) ?? '#FFF')),
    G2: asRgb(new THREE.Color(theme?.get(G2_PART) ?? '#FFF')),
    G3: asRgb(new THREE.Color(theme?.get(G3_PART) ?? '#FFF')),
    default: asRgb(new THREE.Color('#FFF')),
  };

  const getMotionColor = (motion: string): [number, number, number] => {
    if (motion === 'G0') return motionColor.G0;
    if (motion === 'G1') return motionColor.G1;
    if (motion === 'G2') return motionColor.G2;
    if (motion === 'G3') return motionColor.G3;
    return motionColor.default;
  };

  const pushMotionColor = (
    motion: string,
    opacity: number,
    count = 1,
  ): void => {
    colorVertexCount += count;
    if (!shouldBuildColors) {
      return;
    }
    const [r, g, b] = getMotionColor(motion);
    pushFloat32_4Repeat(colorValues, r, g, b, opacity, count);
  };

  const isNewTool = (t: number | undefined): boolean => {
    const tool = t ?? currentTool;
    if (currentTool !== tool) {
      currentTool = tool;
      return true;
    }
    return false;
  };

  const registerToolChange = (tool: number | undefined): void => {
    if (!isNewTool(tool)) {
      return;
    }
    toolchanges.push(colorVertexCount);
    if (
      colorVertexCount <= 20 ||
      colorVertexCount === lastToolchangeColorIndex
    ) {
      return;
    }
    lastToolchangeColorIndex = colorVertexCount;

    const paletteIndex = getComplementaryColour(tcCounter);
    tcCounter++;
    const nextColor = toolpathColors[paletteIndex] ?? toolpathColors[0];
    if (!nextColor) {
      return;
    }
    const rgb = asRgb(nextColor);
    motionColor.G1 = rgb;
    motionColor.G2 = rgb;
    motionColor.G3 = rgb;
  };

  // Progress tracking state — captured by closure in onData
  let progress = 0;
  let currentLines = 0;
  let totalLines = 0;
  for (let i = 0; i < content.length; i++) {
    if (content.charCodeAt(i) === 10) totalLines++;
  }

  // Current line's byte start, updated by the parse loop before each vm.virtualize() call
  let currentLineByteStart = 0;

  const onData = (): void => {
    const vertexIndex = vertices.length / 3;
    pushUint32_1(frames, vertexIndex);
    pushUint32_1(byteOffsets, currentLineByteStart);

    currentLines++;
    const newProgress = Math.floor((currentLines / totalLines) * 100);
    if (newProgress !== progress) {
      progress = newProgress;
      onProgress?.(progress);
    }
  };

  const addLine = (modal: Modal, v1: BasicPosition, v2: BasicPosition): void => {
    const { motion, units, tool } = modal;
    registerToolChange(tool);

    const hasARotation = Math.abs((v2.a ?? 0) - (v1.a ?? 0)) > 0.001;

    if (hasARotation) {
      // Create helical motion with intermediate points
      // Use Math.max(1,...) — no artificial minimum; small-angle moves get 1 segment
      const segments = Math.max(
        1,
        Math.ceil(Math.abs((v2.a ?? 0) - (v1.a ?? 0)) / 5),
      );
      const opacity = motion === 'G0' ? 0.5 : 1;

      // Reusable scalars — no per-iteration object allocation
      let prevX = 0, prevY = 0, prevZ = 0;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const interpolatedA = (v1.a ?? 0) + ((v2.a ?? 0) - (v1.a ?? 0)) * t;

        const interpolatedX = v1.x + (v2.x - v1.x) * t;
        const interpolatedY = v1.y + (v2.y - v1.y) * t;
        const interpolatedZ = applyRotaryRadiusOffset(
          v1.z + (v2.z - v1.z) * t,
        );

        // Inline x-axis rotation: angle = toRadians(-a)
        const angle = -interpolatedA * (Math.PI / 180);
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);
        const currX = interpolatedX;
        const currY = interpolatedY * cosA - interpolatedZ * sinA;
        const currZ = interpolatedY * sinA + interpolatedZ * cosA;

        if (i > 0) {
          pushMotionColor(motion, opacity, 2);
          pushFloat32_6(vertices, prevX, prevY, prevZ, currX, currY, currZ);
        }

        prevX = currX;
        prevY = currY;
        prevZ = currZ;
      }
    } else {
      const newV1 = rotateAxis('x', {
        x: v1.x,
        y: v1.y,
        z: applyRotaryRadiusOffset(v1.z),
        a: (v1.a ?? 0),
      })!;
      v1.x = newV1.x;
      v1.y = newV1.y;
      v1.z = newV1.z;

      const newV2 = rotateAxis('x', {
        x: v2.x,
        y: v2.y,
        z: applyRotaryRadiusOffset(v2.z),
        a: (v2.a ?? 0),
      })!;
      v2.x = newV2.x;
      v2.y = newV2.y;
      v2.z = newV2.z;

      const opacity = motion === 'G0' ? 0.5 : 1;
      pushMotionColor(motion, opacity, 2);
      pushFloat32_6(vertices, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
    }
  };

  // For rotary visualization
  const addCurve = (modal: Modal, v1: BasicPosition, v2: BasicPosition): void => {
    const { motion, tool } = modal;
    registerToolChange(tool);

    const hasARotation = Math.abs((v2.a ?? 0) - (v1.a ?? 0)) > 0.001;

    if (hasARotation) {
      // Create helical curve with A-axis rotation
      // Use Math.max(1,...) — no artificial minimum; small-angle moves get 1 segment
      const segments = Math.max(
        1,
        Math.ceil(Math.abs((v2.a ?? 0) - (v1.a ?? 0)) / 5),
      );

      // Reusable scalars — no per-iteration object allocation
      let prevX = 0, prevY = 0, prevZ = 0;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const interpolatedA = (v1.a ?? 0) + ((v2.a ?? 0) - (v1.a ?? 0)) * t;

        const interpolatedX = v1.x + (v2.x - v1.x) * t;
        const interpolatedY = v1.y + (v2.y - v1.y) * t;
        const interpolatedZ = applyRotaryRadiusOffset(
          v1.z + (v2.z - v1.z) * t,
        );

        // Inline x-axis rotation: angle = toRadians(-a)
        const angle = -interpolatedA * (Math.PI / 180);
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);
        const currX = interpolatedX;
        const currY = interpolatedY * cosA - interpolatedZ * sinA;
        const currZ = interpolatedY * sinA + interpolatedZ * cosA;

        if (i > 0) {
          pushMotionColor(motion, 1, 2);
          pushFloat32_6(vertices, prevX, prevY, prevZ, currX, currY, currZ);
        }

        prevX = currX;
        prevY = currY;
        prevZ = currZ;
      }
    } else {
      const updatedV1 = rotateAxis('x', {
        x: v1.x,
        y: v1.y,
        z: applyRotaryRadiusOffset(v1.z),
        a: (v1.a ?? 0),
      })!;
      const updatedV2 = rotateAxis('x', {
        x: v2.x,
        y: v2.y,
        z: applyRotaryRadiusOffset(v2.z),
        a: (v2.a ?? 0),
      })!;

      const radius = v2.z;
      const startAngle = Math.atan2(updatedV1.z, updatedV1.y);
      const endAngle = Math.atan2(updatedV2.z, updatedV2.y);
      const isClockwise = v2.z > v1.z;

      const arcCurve = new ArcCurve(
        0,
        0,
        radius,
        startAngle,
        endAngle,
        isClockwise,
      );

      const DEGREES_PER_LINE_SEGMENT = 5;
      const angleDiff = Math.abs(v2.z - v1.z);
      const divisions = Math.ceil(angleDiff / DEGREES_PER_LINE_SEGMENT);
      const points = arcCurve.getPoints(divisions);

      for (let i = 0; i < points.length; ++i) {
        const point = points[i];
        pushFloat32_3(vertices, v2.x, point.x, point.y);
        pushMotionColor(motion, 1);
      }
    }
  };

  const addArcCurve = (
    modal: Modal,
    v1: BasicPosition,
    v2: BasicPosition,
    v0: BasicPosition,
  ): void => {
    const { motion, plane, tool } = modal;
    registerToolChange(tool);

    const isClockwise = motion === 'G2';
    const radius = Math.sqrt(
      (v1.x - v0.x) ** 2 + (v1.y - v0.y) ** 2,
    );
    let startAngle = Math.atan2(v1.y - v0.y, v1.x - v0.x);
    let endAngle = Math.atan2(v2.y - v0.y, v2.x - v0.x);

    // Draw full circle if startAngle and endAngle are both zero
    if (startAngle === endAngle) {
      endAngle += 2 * Math.PI;
    }

    const arcCurve = new ArcCurve(
      v0.x,
      v0.y,
      radius,
      startAngle,
      endAngle,
      isClockwise,
    );
    // Adaptive tessellation: ~0.75mm per segment, clamped to [4, 25]
    const arcSpan = Math.abs(endAngle - startAngle);
    const arcLength = arcSpan * radius;
    const divisions = Math.max(4, Math.min(Math.ceil(arcLength / 0.75), 25));
    const points = arcCurve.getPoints(divisions);
    const pointCount = Math.max(points.length - 1, 1);

    for (let i = 0; i < points.length; ++i) {
      const point = points[i];
      const z = ((v2.z - v1.z) / pointCount) * i + v1.z;

      if (plane === 'G17') {
        // XY-plane
        pushFloat32_3(vertices, point.x, point.y, z);
      } else if (plane === 'G18') {
        // ZX-plane
        pushFloat32_3(vertices, point.y, z, point.x);
      } else if (plane === 'G19') {
        // YZ-plane
        pushFloat32_3(vertices, z, point.x, point.y);
      }
      pushMotionColor(motion, 1);
    }
  };

  const vm = new GCodeVirtualizer({
    addLine,
    addArcCurve,
    addCurve,
    collate: true,
    accelerations,
    maxFeedrates,
    atcEnabled,
    onData,
  });

  const contentLength = content.length;
  let lineStart = 0;
  for (let i = 0; i < contentLength; i++) {
    const ch = content.charCodeAt(i);
    if (ch !== 10 && ch !== 13) {
      continue;
    }

    currentLineByteStart = lineStart;
    vm.virtualize(content.slice(lineStart, i));

    if (ch === 13 && i + 1 < contentLength && content.charCodeAt(i + 1) === 10) {
      i++;
    }
    lineStart = i + 1;
  }

  // Match split(/\r?\n/) behavior by emitting the final line, including
  // a trailing empty line when the content ends with a newline.
  currentLineByteStart = lineStart;
  vm.virtualize(content.slice(lineStart, contentLength));

  const fileInfo = vm.generateFileStats();
  fileInfo.toolchanges = toolchanges;

  const tFrames = toUsedUint32View(frames);
  const tVertices = toUsedFloat32View(vertices);
  const tByteOffsets = toUsedUint32View(byteOffsets);

  let colorArray: Float32Array<ArrayBuffer> = new Float32Array(0);
  if (theme) {
    colorArray = new Float32Array(toUsedFloat32View(colorValues));
  }

  return {
    vertices: toCompactFloat32Array(tVertices),
    frames: toCompactUint32Array(tFrames),
    colors: toCompactFloat32Array(colorArray),
    byteOffsets: toCompactUint32Array(tByteOffsets),
    info: fileInfo,
  };
}
