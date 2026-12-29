import type { Result } from '../shared/result';
import type { Side } from '../shared/side';
import { cricketRules, previewCricketTurn } from './cricket/cricket-rules';
import type { CricketState } from './cricket/cricket-rules';
import type { Dart } from './dart';
import type { TurnPreview } from './dart-turn';
import type { GameConfig } from './game-config';
import type { GameError, TurnOutcome } from './game-rules';
import { Game21Rules } from './game21/game21-rules';
import type { Game21State } from './game21/game21-rules';
import { game501Rules, previewGame501Turn } from './game501/game501-rules';
import type { Game501State } from './game501/game501-rules';
import type { TurnInput } from './turn-input';

const game21Rules = new Game21Rules();

export type GameState = Game21State | Game501State | CricketState;

export function initializeGame(config: GameConfig): GameState {
  switch (config.mode) {
    case '21':
      return game21Rules.initialize(config);
    case '501':
      return game501Rules.initialize(config);
    case 'cricket':
      return cricketRules.initialize(config);
  }
}

export function applyTurn(
  state: GameState,
  side: Side,
  input: TurnInput,
): Result<TurnOutcome<GameState>, GameError> {
  switch (state.mode) {
    case '21':
      return game21Rules.applyTurn(state, side, input);
    case '501':
      return game501Rules.applyTurn(state, side, input);
    case 'cricket':
      return cricketRules.applyTurn(state, side, input);
  }
}

export function previewTurn(
  state: GameState,
  side: Side,
  darts: readonly Dart[],
): Result<TurnPreview<GameState>, GameError> {
  switch (state.mode) {
    case '21':
      return game21Rules.previewTurn(state, side, darts);
    case '501':
      return previewGame501Turn(state, side, darts);
    case 'cricket':
      return previewCricketTurn(state, side, darts);
  }
}
