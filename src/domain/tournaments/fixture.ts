import type { MatchPlay } from '../matches/match';
import type { BySide } from '../shared/side';

export type SlotSource =
  | { readonly kind: 'participant'; readonly participantId: string }
  | { readonly kind: 'winner-of' | 'loser-of'; readonly fixtureId: string }
  | { readonly kind: 'bye' };

export interface FixturePlan {
  readonly round: number;
  readonly stage: 'round-robin' | 'tie-break' | 'bracket' | 'final' | 'third-place';
  readonly sources: BySide<SlotSource>;
}

export interface Fixture extends FixturePlan {
  readonly id: string;
  readonly play?: MatchPlay;
}

interface FixturePosition {
  readonly fixture: Fixture;
  readonly participantIds: BySide<string | null>;
}

export type FixtureView = FixturePosition &
  (
    | { readonly status: 'awaitingParticipants' }
    | { readonly status: 'bye'; readonly winnerId: string }
    | {
        readonly status: 'ready' | 'inProgress' | 'betweenLegs';
        readonly participantIds: BySide<string>;
      }
    | {
        readonly status: 'completed';
        readonly participantIds: BySide<string>;
        readonly winnerId: string;
        readonly loserId: string;
        readonly legsWon: BySide<number>;
      }
  );
