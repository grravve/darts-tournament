import type { Dart } from '../domain/games/dart';
import {
  confirmTurn,
  registerDart,
  startNextLeg,
  undoDraftDart,
  undoLastConfirmedTurn,
} from '../domain/matches/match-engine';
import type { MatchError, MatchPlay } from '../domain/matches/match';
import { err } from '../domain/shared/result';
import type { Result } from '../domain/shared/result';
import type { Side } from '../domain/shared/side';
import type { Tournament, TournamentError } from '../domain/tournaments/tournament';
import { openTournamentMatch, saveTournamentMatch } from '../domain/tournaments/tournament-engine';
import type { MatchUpdate } from '../domain/tournaments/tournament-engine';
import type { MatchCommand } from './app-command';

export type MatchAction =
  | { readonly kind: 'open'; readonly opening: Side; readonly legId: string }
  | { readonly kind: 'dart'; readonly dart: Dart }
  | { readonly kind: 'total'; readonly points: number }
  | { readonly kind: 'confirm' | 'undoDart' | 'undoTurn' }
  | { readonly kind: 'nextLeg'; readonly legId: string };

export function applyMatchAction(
  tournament: Tournament,
  { fixtureId, action, confirmedResetIds }: MatchCommand,
): Result<MatchUpdate, TournamentError | MatchError> {
  if (tournament.lifecycle !== 'active' && tournament.lifecycle !== 'completed') {
    return err('INVALID_LIFECYCLE');
  }
  const fixture = tournament.fixtures.find(({ id }) => id === fixtureId);
  if (!fixture) return err('FIXTURE_NOT_FOUND');
  const previous = fixture.play;
  const updated = ((): Result<MatchPlay, TournamentError | MatchError> => {
    const config = tournament.config;
    if (action.kind === 'open') {
      return openTournamentMatch(tournament, fixtureId, action.opening, action.legId);
    }
    if (previous === undefined) return err('FIXTURE_NOT_READY');
    switch (action.kind) {
      case 'dart':
        return registerDart(previous, config, action.dart);
      case 'total':
        return confirmTurn(previous, config, { kind: 'total', points: action.points });
      case 'confirm':
        return confirmTurn(previous, config);
      case 'undoDart':
        return undoDraftDart(previous);
      case 'undoTurn':
        return undoLastConfirmedTurn(previous, config);
      case 'nextLeg':
        return startNextLeg(previous, config, action.legId);
    }
  })();
  return updated.success
    ? saveTournamentMatch(tournament, updated.value, confirmedResetIds)
    : updated;
}
