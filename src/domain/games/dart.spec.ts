import { describe, expect, it } from 'vitest';
import { dartPoints } from './dart';

describe('dartPoints', () => {
  it('counts a miss as zero', () => {
    expect(dartPoints({ kind: 'miss' })).toBe(0);
  });

  it('counts numeric sectors with their multiplier', () => {
    expect(dartPoints({ kind: 'number', sector: 20, multiplier: 3 })).toBe(60);
    expect(dartPoints({ kind: 'number', sector: 18, multiplier: 2 })).toBe(36);
  });

  it('counts outer and inner bull', () => {
    expect(dartPoints({ kind: 'bull', multiplier: 1 })).toBe(25);
    expect(dartPoints({ kind: 'bull', multiplier: 2 })).toBe(50);
  });

  it('rejects invalid sectors', () => {
    expect(() => dartPoints({ kind: 'number', sector: 21, multiplier: 1 })).toThrow(RangeError);
  });
});
