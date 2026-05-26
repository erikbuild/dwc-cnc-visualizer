// ABOUTME: Smoke test verifying the test infrastructure works.
// ABOUTME: Will be removed once real tests exist.

import { describe, it, expect } from 'vitest';

describe('test infrastructure', () => {
  it('runs a basic assertion', () => {
    expect(1 + 1).toBe(2);
  });
});
