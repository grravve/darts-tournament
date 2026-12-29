import { startMatch } from '../matches/match-engine';
import type { MatchError, MatchPlay } from '../matches/match';
import { err, ok } from '../shared/result';
import type { Result } from '../shared/result';
import type { Side } from '../shared/side';
import { projectFixtures } from './fixture-projection';
import type { Fixture, FixtureView } from './fixture';
import { projectStandings, samePair } from './round-robin/standings';
import type { RoundRobinStandings } from './round-robin/standings';
import type { StartedTournament, Tournament, TournamentError } from './tournament';

interface TournamentPosition {
  readonly fixtures: readonly FixtureView[];
  readonly complete: boolean;
}

export type TournamentView = TournamentPosition &
  (
    | { readonly kind: 'round-robin'; readonly standings: RoundRobinStandings }
    | {
        readonly kind: 'single-elimination';
        readonly podium: readonly { readonly participantId: string; readonly place: number }[];
      }
  );

export type MatchUpdate =
  | { readonly kind: 'confirmationRequired'; readonly resetFixtureIds: readonly string[] }
  | { readonly kind: 'applied'; readonly tournament: StartedTournament };

export function projectTournament(
  tournament: StartedTournament,
): Result<TournamentView, TournamentError> {
  const projection = projectFixtures(
    tournament.fixtures,
    tournament.participants,
    tournament.config,
  );
  if (!projection.success) return projection;
  return ok(tournamentPosition(tournament, projection.value.views));
}

export function completeTournament(
  tournament: Tournament,
): Result<StartedTournament, TournamentError> {
  if (tournament.lifecycle !== 'active') return err('INVALID_LIFECYCLE');
  const view = projectTournament(tournament);
  if (!view.success) return view;
  if (!view.value.complete) return err('TOURNAMENT_INCOMPLETE');
  return ok({ ...tournament, lifecycle: 'completed' });
}

export function openTournamentMatch(
  tournament: Tournament,
  fixtureId: string,
  openingSide: Side,
  legId: string,
): Result<MatchPlay, TournamentError | MatchError> {
  if (tournament.lifecycle !== 'active') return err('INVALID_LIFECYCLE');
  const view = projectTournament(tournament);
  if (!view.success) return view;
  const fixture = view.value.fixtures.find(({ fixture }) => fixture.id === fixtureId);
  if (!fixture) return err('FIXTURE_NOT_FOUND');
  if (fixture.status !== 'ready') return err('FIXTURE_NOT_READY');

  const A = tournament.participants.find(({ id }) => id === fixture.participantIds.A);
  const B = tournament.participants.find(({ id }) => id === fixture.participantIds.B);
  if (!A || !B) return err('INVALID_FIXTURE');
  return startMatch(
    fixtureId,
    {
      A: { id: A.id, playerIds: A.playerIds },
      B: { id: B.id, playerIds: B.playerIds },
    },
    openingSide,
    legId,
  );
}

export function scheduleTieBreak(
  tournament: Tournament,
  id: string,
  pair: readonly [string, string],
): Result<StartedTournament, TournamentError> {
  if (tournament.lifecycle !== 'active') return err('INVALID_LIFECYCLE');
  if (!id || tournament.fixtures.some((fixture) => fixture.id === id)) {
    return err('INVALID_FIXTURE_IDS');
  }
  const view = projectTournament(tournament);
  if (!view.success) return view;
  const [A, B] = pair;
  if (
    view.value.kind !== 'round-robin' ||
    !view.value.standings.requiredTieBreaks.some((tied) => samePair(A, B, tied)) ||
    view.value.fixtures.some((existing) => isTieBreakFor(existing, pair))
  ) {
    return err('TIE_BREAK_NOT_REQUIRED');
  }
  const round = tournament.fixtures.reduce((last, fixture) => Math.max(last, fixture.round), 0);
  const tieBreak: Fixture = {
    id,
    round: round + 1,
    stage: 'tie-break',
    sources: {
      A: { kind: 'participant', participantId: A },
      B: { kind: 'participant', participantId: B },
    },
  };
  return ok({ ...tournament, fixtures: [...tournament.fixtures, tieBreak] });
}

export function saveTournamentMatch(
  tournament: Tournament,
  play: MatchPlay,
  confirmedResetIds?: readonly string[],
): Result<MatchUpdate, TournamentError> {
  if (tournament.lifecycle !== 'active' && tournament.lifecycle !== 'completed') {
    return err('INVALID_LIFECYCLE');
  }
  const current = projectTournament(tournament);
  if (!current.success) return current;
  const source = current.value.fixtures.find(({ fixture }) => fixture.id === play.fixtureId);
  if (!source) return err('FIXTURE_NOT_FOUND');
  if (source.status === 'bye' || source.status === 'awaitingParticipants') {
    return err('FIXTURE_NOT_READY');
  }

  const withPlay = tournament.fixtures.map((fixture) =>
    fixture.id === play.fixtureId ? { ...fixture, play } : fixture,
  );
  const projected = projectFixtures(
    withPlay,
    tournament.participants,
    tournament.config,
    play.fixtureId,
  );
  if (!projected.success) return projected;

  let views = projected.value.views;
  const resetFixtureIds = [...projected.value.resetFixtureIds];
  if (tournament.config.format.kind === 'round-robin') {
    const standings = projectStandings(tournament.participants.map(({ id }) => id), views);
    views = views.filter((view) => {
      if (view.fixture.stage !== 'tie-break') return true;
      if (standings.requiredTieBreaks.some((pair) => isTieBreakFor(view, pair))) return true;
      if (view.fixture.play) resetFixtureIds.push(view.fixture.id);
      return false;
    });
  }
  if (resetFixtureIds.length > 0 && !sameFixtureIds(resetFixtureIds, confirmedResetIds)) {
    return ok({ kind: 'confirmationRequired', resetFixtureIds });
  }

  const complete = tournamentPosition(tournament, views).complete;
  return ok({
    kind: 'applied',
    tournament: {
      ...tournament,
      lifecycle: tournament.lifecycle === 'completed' && complete ? 'completed' : 'active',
      fixtures: views.map(({ fixture }) => fixture),
    },
  });
}

function tournamentPosition(
  tournament: StartedTournament,
  fixtures: readonly FixtureView[],
): TournamentView {
  if (tournament.config.format.kind === 'round-robin') {
    const standings = projectStandings(tournament.participants.map(({ id }) => id), fixtures);
    return {
      kind: 'round-robin',
      fixtures,
      standings,
      complete: standings.regularComplete && standings.unresolvedTies.length === 0,
    };
  }

  const final = fixtures.find(({ fixture }) => fixture.stage === 'final');
  const thirdPlace = fixtures.find(({ fixture }) => fixture.stage === 'third-place');
  const podium: { participantId: string; place: number }[] = [];
  if (final?.status === 'completed') {
    podium.push(
      { participantId: final.winnerId, place: 1 },
      { participantId: final.loserId, place: 2 },
    );
  }
  if (thirdPlace?.status === 'completed') {
    podium.push({ participantId: thirdPlace.winnerId, place: 3 });
  }
  return {
    kind: 'single-elimination',
    fixtures,
    podium,
    complete: final?.status === 'completed' && (!thirdPlace || thirdPlace.status === 'completed'),
  };
}

function isTieBreakFor(view: FixtureView, pair: readonly [string, string]): boolean {
  const { A, B } = view.participantIds;
  return view.fixture.stage === 'tie-break' && A !== null && B !== null && samePair(A, B, pair);
}

function sameFixtureIds(expected: readonly string[], actual?: readonly string[]): boolean {
  return actual?.length === expected.length && expected.every((id) => actual.includes(id));
}
