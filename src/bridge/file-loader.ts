// ABOUTME: Downloads gcode files from the RRF controller and processes them into renderable geometry.
// ABOUTME: Bridges DWC's file API and the gcode processing pipeline.

import { processGCode, type ProcessResult } from '../gcode/process';
import { DARK_THEME_VALUES, LIGHT_THEME_VALUES } from '../three/theme';

export interface LoadResult extends ProcessResult {
  byteOffsets: Uint32Array;
}

export async function loadGCodeFile(
  filePath: string,
  store: any,
  options: {
    darkMode?: boolean;
    onProgress?: (percent: number) => void;
  } = {},
): Promise<LoadResult> {
  const content = await downloadFile(filePath, store);
  const theme = options.darkMode !== false ? DARK_THEME_VALUES : LIGHT_THEME_VALUES;

  const machineModel = store.state?.machine?.model;
  const accelerations = extractAccelerations(machineModel);
  const maxFeedrates = extractMaxFeedrates(machineModel);

  const result = processGCode({
    content,
    theme,
    accelerations,
    maxFeedrates,
    onProgress: options.onProgress,
  });

  return result;
}

async function downloadFile(filePath: string, store: any): Promise<string> {
  const baseURL = store.state?.machine?.connector?.hostname || '';
  const url = `${baseURL}/machine/file/${encodeURIComponent(filePath)}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${filePath}: ${response.status} ${response.statusText}`);
  }
  return response.text();
}

function extractAccelerations(model: any): { xAccel?: number; yAccel?: number; zAccel?: number; aAccel?: number } | undefined {
  if (!model?.move?.axes) return undefined;
  const axes = model.move.axes;
  const find = (letter: string) => axes.find((a: any) => a.letter === letter);
  const x = find('X');
  const y = find('Y');
  const z = find('Z');
  const a = find('A');
  return {
    xAccel: x?.acceleration,
    yAccel: y?.acceleration,
    zAccel: z?.acceleration,
    aAccel: a?.acceleration,
  };
}

function extractMaxFeedrates(model: any): { xMaxFeed?: number; yMaxFeed?: number; zMaxFeed?: number; aMaxFeed?: number } | undefined {
  if (!model?.move?.axes) return undefined;
  const axes = model.move.axes;
  const find = (letter: string) => axes.find((a: any) => a.letter === letter);
  const x = find('X');
  const y = find('Y');
  const z = find('Z');
  const a = find('A');
  return {
    xMaxFeed: x?.maxFeedRate,
    yMaxFeed: y?.maxFeedRate,
    zMaxFeed: z?.maxFeedRate,
    aMaxFeed: a?.maxFeedRate,
  };
}
