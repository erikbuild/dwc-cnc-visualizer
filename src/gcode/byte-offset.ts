// ABOUTME: Binary search mapping RRF's job.filePosition (bytes) to visualization frame indices.
// ABOUTME: Bridges the gap between RRF's byte-based progress and gSender's line-based progress.

export function binarySearchUpperBound(byteOffsets: Uint32Array, target: number): number {
  const len = byteOffsets.length;
  if (len === 0) {
    return 0;
  }

  if (target >= byteOffsets[len - 1]) {
    return len - 1;
  }

  if (target < byteOffsets[0]) {
    return 0;
  }

  let lo = 0;
  let hi = len - 1;

  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (byteOffsets[mid] <= target) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  return lo;
}
