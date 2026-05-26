// ABOUTME: Tests for the gcode line parser (tokenizer).
// ABOUTME: Covers scanLineFast, parseLine, and comment/whitespace stripping.

import { describe, it, expect, beforeEach } from 'vitest';
import {
  scanLineFast,
  createFastLineScanScratch,
  parseLine,
  stripCommentsAndWhitespace,
} from '@/gcode/parser';
import type { FastLineScanScratch } from '@/types';

describe('stripCommentsAndWhitespace', () => {
  it('removes parenthesized comments', () => {
    expect(stripCommentsAndWhitespace('G0 (rapid) X10')).toBe('G0X10');
  });

  it('removes semicolon comments', () => {
    expect(stripCommentsAndWhitespace('G1 X5 ; feed move')).toBe('G1X5');
  });

  it('removes both comment styles', () => {
    expect(stripCommentsAndWhitespace('G1 (cut) X5 ; done')).toBe('G1X5');
  });

  it('removes whitespace', () => {
    expect(stripCommentsAndWhitespace('G0  X 10  Y 20')).toBe('G0X10Y20');
  });

  it('handles empty string', () => {
    expect(stripCommentsAndWhitespace('')).toBe('');
  });

  it('handles comment-only line', () => {
    expect(stripCommentsAndWhitespace('; this is a comment')).toBe('');
  });
});

describe('scanLineFast', () => {
  let scratch: FastLineScanScratch;

  beforeEach(() => {
    scratch = createFastLineScanScratch();
  });

  it('parses empty line', () => {
    scanLineFast('', scratch);
    expect(scratch.count).toBe(0);
    expect(scratch.hasInvalidTokens).toBe(false);
  });

  it('parses simple G0 with XYZ', () => {
    scanLineFast('G0 X10 Y20 Z-5', scratch);
    expect(scratch.count).toBe(4);
    expect(scratch.letters).toEqual(['G', 'X', 'Y', 'Z']);
    expect(scratch.values).toEqual(['0', '10', '20', '-5']);
  });

  it('parses G1 with feed rate', () => {
    scanLineFast('G1 X10 F500', scratch);
    expect(scratch.count).toBe(3);
    expect(scratch.letters).toEqual(['G', 'X', 'F']);
    expect(scratch.values).toEqual(['1', '10', '500']);
  });

  it('parses G2 arc with IJK', () => {
    scanLineFast('G2 X10 Y10 I5 J0', scratch);
    expect(scratch.count).toBe(5);
    expect(scratch.letters).toEqual(['G', 'X', 'Y', 'I', 'J']);
  });

  it('parses spindle and tool commands', () => {
    scanLineFast('M3 S18000', scratch);
    expect(scratch.count).toBe(2);
    expect(scratch.letters).toEqual(['M', 'S']);
    expect(scratch.values).toEqual(['3', '18000']);
  });

  it('parses tool select', () => {
    scanLineFast('T1', scratch);
    expect(scratch.count).toBe(1);
    expect(scratch.letters).toEqual(['T']);
    expect(scratch.values).toEqual(['1']);
  });

  it('skips N line numbers', () => {
    scanLineFast('N100 G0 X10', scratch);
    expect(scratch.count).toBe(2);
    expect(scratch.letters).toEqual(['G', 'X']);
  });

  it('skips inline parenthesized comments', () => {
    scanLineFast('G0 (rapid move) X10', scratch);
    expect(scratch.count).toBe(2);
    expect(scratch.letters).toEqual(['G', 'X']);
  });

  it('skips semicolon comments', () => {
    scanLineFast('G0 X10 ; move to start', scratch);
    expect(scratch.count).toBe(2);
    expect(scratch.letters).toEqual(['G', 'X']);
  });

  it('handles whitespace-only line', () => {
    scanLineFast('   \t  ', scratch);
    expect(scratch.count).toBe(0);
  });

  it('handles decimal values', () => {
    scanLineFast('G1 X10.5 Y-3.25 Z0.001', scratch);
    expect(scratch.values).toEqual(['1', '10.5', '-3.25', '0.001']);
  });

  it('handles A-axis (rotary)', () => {
    scanLineFast('G1 X10 A90', scratch);
    expect(scratch.count).toBe(3);
    expect(scratch.letters).toEqual(['G', 'X', 'A']);
    expect(scratch.values).toEqual(['1', '10', '90']);
  });

  it('handles mixed G and M codes on one line', () => {
    scanLineFast('G90 G1 X10 M8', scratch);
    expect(scratch.count).toBe(4);
    expect(scratch.letters).toEqual(['G', 'G', 'X', 'M']);
    expect(scratch.values).toEqual(['90', '1', '10', '8']);
  });

  it('parses $ commands (grbl)', () => {
    scanLineFast('$H', scratch);
    expect(scratch.count).toBe(1);
    expect(scratch.letters).toEqual(['$']);
    expect(scratch.values).toEqual(['H']);
  });

  it('parses $$ command', () => {
    scanLineFast('$$', scratch);
    expect(scratch.count).toBe(1);
    expect(scratch.letters).toEqual(['$']);
    expect(scratch.values).toEqual(['$']);
  });

  it('handles checksum', () => {
    scanLineFast('G0 X10*47', scratch);
    expect(scratch.letters).toContain('*');
  });

  it('flags invalid tokens', () => {
    scanLineFast('G0 X10 Q5', scratch);
    expect(scratch.hasInvalidTokens).toBe(true);
  });

  it('reuses scratch across calls', () => {
    scanLineFast('G0 X10', scratch);
    expect(scratch.count).toBe(2);

    scanLineFast('G1 Y5 Z-1', scratch);
    expect(scratch.count).toBe(3);
    expect(scratch.letters).toEqual(['G', 'Y', 'Z']);
  });
});

describe('parseLine', () => {
  it('parses simple G0', () => {
    const result = parseLine('G0 X10 Y20');
    expect(result.line).toBe('G0 X10 Y20');
    expect(result.words).toEqual([
      ['G', '0'],
      ['X', '10'],
      ['Y', '20'],
    ]);
  });

  it('strips comments before parsing', () => {
    const result = parseLine('G1 X5 (cut here) ; done');
    expect(result.words).toEqual([
      ['G', '1'],
      ['X', '5'],
    ]);
  });

  it('extracts line number', () => {
    const result = parseLine('N100 G0 X10');
    expect(result.ln).toBe(100);
    expect(result.words).toEqual([
      ['G', '0'],
      ['X', '10'],
    ]);
  });

  it('validates checksum', () => {
    const result = parseLine('G0 X10*999');
    expect(result.cs).toBe(999);
    expect(result.err).toBe(true);
  });

  it('handles empty line', () => {
    const result = parseLine('');
    expect(result.words).toEqual([]);
  });

  it('handles comment-only line', () => {
    const result = parseLine('; just a comment');
    expect(result.words).toEqual([]);
  });

  it('parses $ commands', () => {
    const result = parseLine('$H');
    expect(result.cmds).toContain('$H');
  });

  it('preserves original line text', () => {
    const line = 'G1 X10.5 Y-3.2 F800 ; cutting';
    const result = parseLine(line);
    expect(result.line).toBe(line);
  });

  it('parses decimal values as numbers', () => {
    const result = parseLine('G1 X10.5');
    expect(result.words[1]).toEqual(['X', '10.5']);
  });

  it('handles R-form arc', () => {
    const result = parseLine('G2 X10 Y10 R5');
    expect(result.words).toEqual([
      ['G', '2'],
      ['X', '10'],
      ['Y', '10'],
      ['R', '5'],
    ]);
  });
});
