// ABOUTME: Shared type definitions for the CNC visualizer plugin.
// ABOUTME: Extracted from gSender's scattered type definitions (GPL-3.0, Sienci Labs).

export interface BasicPosition {
  x: number;
  y: number;
  z: number;
  a?: number;
  b?: number;
  c?: number;
}

export interface BBox {
  min: {
    x: number;
    y: number;
    z: number;
    a?: number;
  };
  max: {
    x: number;
    y: number;
    z: number;
    a?: number;
  };
  delta?: {
    x: number;
    y: number;
    z: number;
    a?: number;
  };
}

export const FILE_TYPE = {
  DEFAULT: 'DEFAULT',
  ROTARY: 'ROTARY',
  FOUR_AXIS: 'FOUR_AXIS',
} as const;

export type FileType = (typeof FILE_TYPE)[keyof typeof FILE_TYPE];

export interface Modal {
  motion: string;
  wcs: string;
  plane: string;
  units: string;
  distance: string;
  arc: string;
  feedrate: string;
  cutter: string;
  tlo: string;
  program: string;
  spindle: string;
  coolant: string;
  tool: number;
}

export interface SpindleToolEvent {
  S?: number;
  T?: number;
  M?: number;
  TC?: boolean;
  comment?: string;
}

export interface FileStats {
  fileModal: string;
  total: number;
  toolSet: string[];
  spindleSet: string[];
  movementSet: string[];
  estimatedTime: number;
  bbox: BBox;
  fileType: FileType;
  usedAxes: string[];
  invalidLines: string[];
  toolchanges: number[];
  spindleToolEvents: Record<number, SpindleToolEvent>;
}

export interface ParseLineResult {
  line: string;
  words: [string, string][];
  ln?: number;
  cs?: number;
  cmds?: string[];
  err?: boolean;
}

export interface FastLineScanScratch {
  letters: string[];
  values: string[];
  count: number;
  hasInvalidTokens: boolean;
}
