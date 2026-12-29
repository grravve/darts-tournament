import type { Dart } from '../games/dart';
import type { TurnPreview } from '../games/dart-turn';
import type { GameConfig } from '../games/game-config';
import type { GameState } from '../games/game-engine';
import type { GameError } from '../games/game-rules';
import type { TurnInput } from '../games/turn-input';
import type { BySide, Side } from '../shared/side';

export interface MatchSettings {
  readonly game: GameConfig;
  readonly legsToWin: number;
}

export function validMatchSettings({ game, legsToWin }: MatchSettings): boolean {
  return (
    Number.isSafeInteger(legsToWin) &&
    legsToWin > 0 &&
    (game.mode !== '21' || (Number.isSafeInteger(game.penaltyLimit) && game.penaltyLimit > 0))
  );
}

export interface MatchParticipant {
  readonly id: string;
  readonly playerIds: readonly [string] | readonly [string, string];
}

export interface TurnRecord {
  readonly side: Side;
  readonly playerId: string;
  readonly input: TurnInput;
}

export interface LegRecord {
  readonly id: string;
  readonly openingSide: Side;
  readonly openingPlayerIndexBySide: BySide<number>;
  readonly turns: readonly TurnRecord[];
}

export interface MatchPlay {
  readonly fixtureId: string;
  readonly participants: BySide<MatchParticipant>;
  readonly legs: readonly LegRecord[];
  readonly draft?: readonly Dart[];
}

interface MatchPosition {
  readonly leg: LegRecord;
  readonly game: GameState;
  readonly legsWon: BySide<number>;
}

export type MatchView = MatchPosition &
  (
    | {
        readonly status: 'inProgress';
        readonly side: Side;
        readonly playerId: string;
        readonly draft: TurnPreview<GameState>;
      }
    | { readonly status: 'betweenLegs' }
    | { readonly status: 'completed'; readonly winner: Side }
  );

export type MatchError =
  | GameError
  | 'INVALID_LINEUP'
  | 'INVALID_MATCH_SETTINGS'
  | 'INVALID_HISTORY'
  | 'INVALID_LEG_ID'
  | 'NO_ACTIVE_LEG'
  | 'LEG_IN_PROGRESS'
  | 'MATCH_ALREADY_FINISHED'
  | 'DRAFT_IN_PROGRESS'
  | 'NOTHING_TO_UNDO';
