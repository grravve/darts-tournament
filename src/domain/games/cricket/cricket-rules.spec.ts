import { describe, expect, it } from 'vitest';
import type { Dart } from '../dart';
import { cricketRules, previewCricketTurn } from './cricket-rules';
import type { CricketState } from './cricket-rules';

const miss: Dart = { kind: 'miss' };
const triple20: Dart = { kind: 'number', sector: 20, multiplier: 3 };
const outerBull: Dart = { kind: 'bull', multiplier: 1 };
const innerBull: Dart = { kind: 'bull', multiplier: 2 };
const initial = cricketRules.initialize({ mode: 'cricket' });

function closingState(opponentPoints: number): CricketState {
  return {
    ...initial,
    marks: {
      ...initial.marks,
      A: { 15: 3, 16: 3, 17: 3, 18: 3, 19: 3, 20: 3, bull: 2 },
    },
    points: { A: 0, B: opponentPoints },
  };
}

describe('Cricket', () => {
  it('starts with no marks, scores only cricket targets, and counts excess marks', () => {
    const result = cricketRules.applyTurn(initial, 'A', {
      kind: 'darts',
      darts: [
        { kind: 'number', sector: 14, multiplier: 3 },
        { kind: 'number', sector: 20, multiplier: 2 },
        triple20,
      ],
    });
    expect(result).toMatchObject({
      success: true,
      value: { state: { marks: { A: { 20: 3 } }, points: { A: 40, B: 0 } } },
    });
    expect(initial.marks.A[20]).toBe(0);
    expect(initial.marks.B[20]).toBe(0);
  });

  it('still closes a target but scores no excess if the opponent closed it', () => {
    const state: CricketState = {
      ...initial,
      marks: { ...initial.marks, B: { ...initial.marks.B, 20: 3 } },
    };
    expect(
      cricketRules.applyTurn(state, 'A', { kind: 'darts', darts: [triple20, triple20, miss] }),
    ).toMatchObject({
      success: true,
      value: { state: { marks: { A: { 20: 3 }, B: { 20: 3 } }, points: { A: 0, B: 0 } } },
    });
  });

  it('counts an outer Bull as one mark, an inner Bull as two and excess as 25 per mark', () => {
    expect(
      cricketRules.applyTurn(initial, 'B', {
        kind: 'darts',
        darts: [outerBull, innerBull, innerBull],
      }),
    ).toMatchObject({
      success: true,
      value: { state: { marks: { B: { bull: 3 } }, points: { A: 0, B: 50 } } },
    });
  });

  it('wins immediately at equal points after closing the final target', () => {
    const state = closingState(0);
    const darts = [outerBull];
    expect(previewCricketTurn(state, 'A', darts)).toMatchObject({
      success: true,
      value: { status: 'terminal', outcome: { winner: 'A', resolution: 'win' } },
    });
    const result = cricketRules.applyTurn(state, 'A', { kind: 'darts', darts });
    expect(result).toMatchObject({ success: true, value: { winner: 'A', resolution: 'win' } });
    expect(cricketRules.applyTurn(state, 'A', { kind: 'darts', darts: [...darts, miss] })).toEqual({
      success: false,
      error: 'INVALID_TURN',
    });
    if (!result.success) throw new Error(result.error);
    expect(
      cricketRules.applyTurn(result.value.state, 'B', { kind: 'darts', darts: [miss] }),
    ).toEqual({ success: false, error: 'LEG_ALREADY_FINISHED' });
  });

  it('keeps playing behind on points and ends as soon as scoring catches up', () => {
    const state = closingState(40);
    expect(previewCricketTurn(state, 'A', [outerBull])).toMatchObject({
      success: true,
      value: {
        status: 'incomplete',
        outcome: { winner: null, state: { marks: { A: { bull: 3 } } } },
      },
    });
    expect(
      cricketRules.applyTurn(state, 'A', { kind: 'darts', darts: [outerBull, triple20] }),
    ).toMatchObject({
      success: true,
      value: { winner: 'A', state: { points: { A: 60, B: 40 } } },
    });
  });

  it('rejects quick totals, incomplete nonterminal approaches and invalid darts', () => {
    expect(cricketRules.applyTurn(initial, 'A', { kind: 'total', points: 60 })).toEqual({
      success: false,
      error: 'TOTAL_INPUT_NOT_ALLOWED',
    });
    expect(cricketRules.applyTurn(initial, 'A', { kind: 'darts', darts: [triple20] })).toEqual({
      success: false,
      error: 'INVALID_TURN',
    });
    expect(
      previewCricketTurn(initial, 'A', [{ kind: 'number', sector: 0, multiplier: 1 }]),
    ).toEqual({ success: false, error: 'INVALID_DART' });
  });
});
