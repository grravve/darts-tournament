import { describe, expect, it } from 'vitest';
import type { Side } from '../../shared/side';
import type { TurnInput } from '../turn-input';
import { Game21Rules } from './game21-rules';
import type { Game21State } from './game21-rules';

const rules = new Game21Rules();

function apply(state: Game21State, side: Side, input: TurnInput): Game21State {
  const result = rules.applyTurn(state, side, input);
  if (!result.success) throw new Error(result.error);
  return result.value.state;
}

describe('Game21Rules', () => {
  it('initializes the threshold and both sides', () => {
    expect(rules.initialize({ mode: '21', penaltyLimit: 7 })).toEqual({
      mode: '21',
      threshold: 21,
      penalties: { A: 0, B: 0 },
      penaltyLimit: 7,
      winner: null,
    });
  });

  it('rejects a non-positive limit', () => {
    expect(() => rules.initialize({ mode: '21', penaltyLimit: 0 })).toThrow(RangeError);
  });

  it('raises the threshold and accepts an equal score without a penalty', () => {
    const initial = rules.initialize({ mode: '21', penaltyLimit: 7 });
    const first = apply(initial, 'A', { kind: 'total', points: 26 });
    const second = apply(first, 'B', { kind: 'total', points: 45 });
    const third = apply(second, 'A', { kind: 'total', points: 45 });
    expect(third.threshold).toBe(45);
    expect(third.penalties).toEqual({ A: 0, B: 0 });
    expect(initial.threshold).toBe(21);
  });

  it('penalizes the side that misses the target and resets it to 21', () => {
    const initial = rules.initialize({ mode: '21', penaltyLimit: 7 });
    const raised = apply(initial, 'A', { kind: 'total', points: 45 });
    const reset = apply(raised, 'B', { kind: 'total', points: 32 });
    expect(reset.penalties).toEqual({ A: 0, B: 1 });
    expect(reset.threshold).toBe(21);
    expect(raised.penalties.B).toBe(0);
  });

  it('counts an approach recorded as individual darts', () => {
    const state = apply(rules.initialize({ mode: '21', penaltyLimit: 7 }), 'A', {
      kind: 'darts',
      darts: [
        { kind: 'number', sector: 20, multiplier: 2 },
        { kind: 'number', sector: 1, multiplier: 1 },
        { kind: 'miss' },
      ],
    });
    expect(state.threshold).toBe(41);
  });

  it('ends a leg when the configured penalty limit is reached', () => {
    const initial = rules.initialize({ mode: '21', penaltyLimit: 2 });
    const first = apply(initial, 'A', { kind: 'total', points: 0 });
    const result = rules.applyTurn(first, 'A', { kind: 'total', points: 0 });
    expect(result).toMatchObject({
      success: true,
      value: { winner: 'B', resolution: 'win', state: { penalties: { A: 2, B: 0 } } },
    });
  });

  it('does not continue a completed leg', () => {
    const initial = rules.initialize({ mode: '21', penaltyLimit: 1 });
    const complete = apply(initial, 'B', { kind: 'total', points: 0 });
    expect(rules.applyTurn(complete, 'A', { kind: 'total', points: 180 })).toEqual({
      success: false,
      error: 'LEG_ALREADY_FINISHED',
    });
  });

  it('rejects impossible totals or invalid darts without changing state', () => {
    const state = rules.initialize({ mode: '21', penaltyLimit: 7 });
    expect(rules.applyTurn(state, 'A', { kind: 'total', points: 179 })).toEqual({
      success: false,
      error: 'INVALID_TURN',
    });
    expect(
      rules.applyTurn(state, 'A', {
        kind: 'darts',
        darts: [{ kind: 'number', sector: 21, multiplier: 1 }, { kind: 'miss' }, { kind: 'miss' }],
      }),
    ).toEqual({ success: false, error: 'INVALID_DART' });
    expect(state.penalties).toEqual({ A: 0, B: 0 });
  });
});
