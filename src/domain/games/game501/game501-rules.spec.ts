import { describe, expect, it } from 'vitest';
import type { Dart } from '../dart';
import { game501Rules, previewGame501Turn } from './game501-rules';

const miss: Dart = { kind: 'miss' };
const single20: Dart = { kind: 'number', sector: 20, multiplier: 1 };
const double20: Dart = { kind: 'number', sector: 20, multiplier: 2 };
const innerBull: Dart = { kind: 'bull', multiplier: 2 };
const initial = game501Rules.initialize({ mode: '501' });

function atScore(score: number) {
  return { ...initial, remaining: { ...initial.remaining, A: score } };
}

describe('501', () => {
  it('starts on 501 and deducts three darts from the throwing side only', () => {
    expect(initial.remaining).toEqual({ A: 501, B: 501 });
    expect(
      game501Rules.applyTurn(initial, 'B', { kind: 'darts', darts: [single20, innerBull, miss] }),
    ).toMatchObject({
      success: true,
      value: { state: { remaining: { A: 501, B: 431 } }, resolution: 'normal', winner: null },
    });
  });

  it.each([
    { score: 40, dart: double20 },
    { score: 50, dart: innerBull },
  ])('allows a one-dart checkout from $score with a double', ({ score, dart }) => {
    const result = game501Rules.applyTurn(atScore(score), 'A', { kind: 'darts', darts: [dart] });
    expect(result).toMatchObject({
      success: true,
      value: { state: { remaining: { A: 0, B: 501 } }, resolution: 'win', winner: 'A' },
    });
    if (!result.success) throw new Error(result.error);
    expect(game501Rules.applyTurn(result.value.state, 'B', { kind: 'total', points: 0 })).toEqual({
      success: false,
      error: 'LEG_ALREADY_FINISHED',
    });
  });

  it.each([39, 40, 41])('rolls back the full approach after a bust from %i', (score) => {
    const state = atScore(score);
    const darts = [single20, single20];
    expect(previewGame501Turn(state, 'A', darts)).toEqual({
      success: true,
      value: { status: 'terminal', outcome: { state, resolution: 'bust', winner: null } },
    });
    expect(game501Rules.applyTurn(state, 'A', { kind: 'darts', darts })).toEqual({
      success: true,
      value: { state, resolution: 'bust', winner: null },
    });
    expect(game501Rules.applyTurn(state, 'A', { kind: 'darts', darts: [...darts, miss] })).toEqual({
      success: false,
      error: 'INVALID_TURN',
    });
  });

  it('rejects darts after a finish and validates detailed inputs', () => {
    expect(
      game501Rules.applyTurn(atScore(40), 'A', { kind: 'darts', darts: [double20, miss] }),
    ).toEqual({ success: false, error: 'INVALID_TURN' });
    expect(game501Rules.applyTurn(initial, 'A', { kind: 'darts', darts: [miss] })).toEqual({
      success: false,
      error: 'INVALID_TURN',
    });
    expect(
      previewGame501Turn(initial, 'A', [{ kind: 'number', sector: 21, multiplier: 1 }]),
    ).toEqual({ success: false, error: 'INVALID_DART' });
  });

  it('accepts a reachable quick total only while leaving a remainder of at least two', () => {
    expect(game501Rules.applyTurn(atScore(42), 'A', { kind: 'total', points: 40 })).toMatchObject({
      success: true,
      value: { state: { remaining: { A: 2 } } },
    });
    for (const score of [39, 40, 41]) {
      expect(game501Rules.applyTurn(atScore(score), 'A', { kind: 'total', points: 40 })).toEqual({
        success: false,
        error: 'TOTAL_INPUT_NOT_ALLOWED',
      });
    }
    expect(game501Rules.applyTurn(initial, 'A', { kind: 'total', points: 179 })).toEqual({
      success: false,
      error: 'INVALID_TURN',
    });
  });
});
