// ABOUTME: Web Worker entry point — delegates to processGCode and posts results back.
// ABOUTME: Runs in a separate thread to avoid blocking the UI during gcode parsing.

import { processGCode } from './process';

self.onmessage = function ({ data }) {
  const { content, theme, accelerations, maxFeedrates, atcEnabled, rotaryDiameterOffsetEnabled } = data;

  const themeMap = theme instanceof Map ? theme : new Map(Object.entries(theme || {}));

  const result = processGCode({
    content,
    theme: themeMap,
    accelerations,
    maxFeedrates,
    atcEnabled,
    rotaryDiameterOffsetEnabled,
    onProgress(progress: number) {
      (self as unknown as Worker).postMessage({ type: 'progress', progress });
    },
  });

  const message = {
    type: 'complete',
    vertices: result.vertices.buffer,
    frames: result.frames.buffer,
    colors: result.colors.buffer,
    byteOffsets: result.byteOffsets.buffer,
    verticesLen: result.vertices.length,
    framesLen: result.frames.length,
    colorsLen: result.colors.length,
    byteOffsetsLen: result.byteOffsets.length,
    info: result.info,
  };

  (self as unknown as Worker).postMessage(message, [
    result.vertices.buffer,
    result.frames.buffer,
    result.colors.buffer,
    result.byteOffsets.buffer,
  ]);
};
