import { err, ok } from '../../shared/result';
import type { Result } from '../../shared/result';
import type { BySide, Side } from '../../shared/side';
import type { Dart } from '../dart';
import { confirmDartTurn, evaluateDartTurn } from '../dart-turn';
import type { TurnPreview } from '../dart-turn';
import type { GameConfig } from '../game-config';
import type { GameError, GameRules, TurnOutcome } from '../game-rules';
import { isPossibleTurnTotal } from '../turn-input';

export interface Game501State {
  readonly mode: '501';
  readonly remaining: BySide<number>;
  readonly winner: Side | null;
}

export function previewGame501Turn(
  state: Game501State,
  side: Side,
  darts: readonly Dart[],
): Result<TurnPreview<Game501State>, GameError> {
  return evaluateDartTurn(state, darts, (current, dart, points) => {
    const remaining = current.remaining[side] - points;
    const isDouble = dart.kind !== 'miss' && dart.multiplier === 2;
    if (remaining < 0 || remaining === 1 || (remaining === 0 && !isDouble)) {
      return { state, resolution: 'bust', winner: null };
    }

    return scoreTurn(current, side, remaining);
  });
}

function scoreTurn(state: Game501State, side: Side, remaining: number): TurnOutcome<Game501State> {
  const winner = remaining === 0 ? side : null;
  return {
    state: { ...state, remaining: { ...state.remaining, [side]: remaining }, winner },
    resolution: winner === null ? 'normal' : 'win',
    winner,
  };
}

export const game501Rules: GameRules<Game501State, Extract<GameConfig, { mode: '501' }>> = {
  initialize: () => ({ mode: '501', remaining: { A: 501, B: 501 }, winner: null }),

  applyTurn(state, side, input) {
    if (state.winner !== null) return err('LEG_ALREADY_FINISHED');
    if (input.kind === 'darts') {
      return confirmDartTurn(previewGame501Turn(state, side, input.darts));
    }
    if (!isPossibleTurnTotal(input.points)) return err('INVALID_TURN');
    const remaining = state.remaining[side] - input.points;
    if (remaining < 2) return err('TOTAL_INPUT_NOT_ALLOWED');
    return ok(scoreTurn(state, side, remaining));
  },
};
