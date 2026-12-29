import { err, ok } from '../../shared/result';
import type { Result } from '../../shared/result';
import { oppositeSide } from '../../shared/side';
import type { BySide, Side } from '../../shared/side';
import type { Game21Config } from '../game-config';
import type { GameError, GameRules, TurnOutcome } from '../game-rules';
import { completeTurnPoints } from '../turn-input';
import type { TurnInput } from '../turn-input';

const INITIAL_THRESHOLD = 21;

export interface Game21State {
  readonly mode: '21';
  readonly threshold: number;
  readonly penalties: BySide<number>;
  readonly penaltyLimit: number;
  readonly winner: Side | null;
}

export class Game21Rules implements GameRules<Game21State, Game21Config> {
  initialize(config: Game21Config): Game21State {
    if (!Number.isSafeInteger(config.penaltyLimit) || config.penaltyLimit < 1) {
      throw new RangeError('Penalty limit must be a positive safe integer');
    }
    return {
      mode: '21',
      threshold: INITIAL_THRESHOLD,
      penalties: { A: 0, B: 0 },
      penaltyLimit: config.penaltyLimit,
      winner: null,
    };
  }

  applyTurn(
    state: Game21State,
    side: Side,
    input: TurnInput,
  ): Result<TurnOutcome<Game21State>, GameError> {
    if (state.winner !== null) return err('LEG_ALREADY_FINISHED');

    const points = completeTurnPoints(input);
    if (!points.success) return points;

    if (points.value >= state.threshold) {
      const nextState: Game21State = { ...state, threshold: points.value };
      return ok({ state: nextState, resolution: 'normal', winner: null });
    }

    const penalties: BySide<number> = {
      ...state.penalties,
      [side]: state.penalties[side] + 1,
    };
    const winner = penalties[side] >= state.penaltyLimit ? oppositeSide(side) : null;
    const nextState: Game21State = { ...state, threshold: INITIAL_THRESHOLD, penalties, winner };
    return ok({ state: nextState, resolution: winner === null ? 'normal' : 'win', winner });
  }
}
