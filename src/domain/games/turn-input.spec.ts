import { describe, expect, it } from 'vitest';
import { completeTurnPoints, isPossibleTurnTotal } from './turn-input';

describe('legal approach totals', () => {
  it('accepts 0, 21, 100, and 180', () => {
    for (const total of [0, 21, 100, 180]) expect(isPossibleTurnTotal(total)).toBe(true);
  });

  it('rejects unreachable, negative, fractional or excessive values', () => {
    for (const total of [179, -1, 181, 21.5, Number.NaN]) {
      expect(isPossibleTurnTotal(total)).toBe(false);
    }
  });

  it('counts three actual darts without inventing a decomposition for totals', () => {
    expect(
      completeTurnPoints({
        kind: 'darts',
        darts: [
          { kind: 'number', sector: 20, multiplier: 3 },
          { kind: 'bull', multiplier: 2 },
          { kind: 'miss' },
        ],
      }),
    ).toEqual({ success: true, value: 110 });
  });

  it('rejects fewer than three darts for a non-terminal full approach', () => {
    expect(completeTurnPoints({ kind: 'darts', darts: [{ kind: 'miss' }] })).toEqual({
      success: false,
      error: 'INVALID_TURN',
    });
  });
});
