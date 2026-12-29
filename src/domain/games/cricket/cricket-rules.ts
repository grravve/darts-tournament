import { err } from '../../shared/result';
import type { Result } from '../../shared/result';
import { oppositeSide } from '../../shared/side';
import type { BySide, Side } from '../../shared/side';
import type { Dart } from '../dart';
import { confirmDartTurn, evaluateDartTurn } from '../dart-turn';
import type { TurnPreview } from '../dart-turn';
import type { GameConfig } from '../game-config';
import type { GameError, GameRules } from '../game-rules';

const CRICKET_TARGETS = [15, 16, 17, 18, 19, 20, 'bull'] as const;
type Target = (typeof CRICKET_TARGETS)[number];
type Marks = Readonly<Record<Target, 0 | 1 | 2 | 3>>;

const EMPTY_MARKS: Marks = { 15: 0, 16: 0, 17: 0, 18: 0, 19: 0, 20: 0, bull: 0 };

export interface CricketState {
  readonly mode: 'cricket';
  readonly marks: BySide<Marks>;
  readonly points: BySide<number>;
  readonly winner: Side | null;
}

export function previewCricketTurn(
  state: CricketState,
  side: Side,
  darts: readonly Dart[],
): Result<TurnPreview<CricketState>, GameError> {
  const opponent = oppositeSide(side);
  return evaluateDartTurn(state, darts, (current, dart) => {
    if (dart.kind === 'miss') return { state: current, resolution: 'normal', winner: null };
    const target =
      dart.kind === 'bull' ? 'bull' : CRICKET_TARGETS.find((value) => value === dart.sector);
    if (target === undefined) return { state: current, resolution: 'normal', winner: null };

    const total = current.marks[side][target] + dart.multiplier;
    const marks: Marks = {
      ...current.marks[side],
      [target]: total === 1 ? 1 : total === 2 ? 2 : 3,
    };
    const excess = current.marks[opponent][target] === 3 ? 0 : Math.max(0, total - 3);
    const points = current.points[side] + excess * (target === 'bull' ? 25 : target);
    const won =
      points >= current.points[opponent] && CRICKET_TARGETS.every((key) => marks[key] === 3);
    const winner = won ? side : null;
    return {
      state: {
        ...current,
        marks: { ...current.marks, [side]: marks },
        points: { ...current.points, [side]: points },
        winner,
      },
      resolution: won ? 'win' : 'normal',
      winner,
    };
  });
}

export const cricketRules: GameRules<CricketState, Extract<GameConfig, { mode: 'cricket' }>> = {
  initialize: () => ({
    mode: 'cricket',
    marks: { A: EMPTY_MARKS, B: EMPTY_MARKS },
    points: { A: 0, B: 0 },
    winner: null,
  }),

  applyTurn(state, side, input) {
    if (state.winner !== null) return err('LEG_ALREADY_FINISHED');
    if (input.kind === 'total') return err('TOTAL_INPUT_NOT_ALLOWED');
    return confirmDartTurn(previewCricketTurn(state, side, input.darts));
  },
};
