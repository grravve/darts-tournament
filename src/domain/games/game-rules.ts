import type { Result } from '../shared/result';
import type { Side } from '../shared/side';
import type { TurnInput } from './turn-input';

export type GameError =
  'INVALID_DART' | 'INVALID_TURN' | 'TOTAL_INPUT_NOT_ALLOWED' | 'LEG_ALREADY_FINISHED';

export interface TurnOutcome<S> {
  readonly state: S;
  readonly resolution: 'normal' | 'bust' | 'win';
  readonly winner: Side | null;
}

export interface GameRules<S, C> {
  initialize(config: C): S;
  applyTurn(state: S, side: Side, input: TurnInput): Result<TurnOutcome<S>, GameError>;
}
