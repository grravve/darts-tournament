import type { Fixture, SlotSource } from '../../domain/tournaments/fixture';
import type { ParticipantEntry, TournamentParticipant } from '../../domain/tournaments/participant';
import { planRoundRobin } from '../../domain/tournaments/round-robin/schedule';
import { samePair } from '../../domain/tournaments/round-robin/standings';
import { planBracket } from '../../domain/tournaments/single-elimination/bracket';
import { projectTournament } from '../../domain/tournaments/tournament-engine';
import { initialFixtureCount } from '../../domain/tournaments/tournament';
import type { StartedTournament } from '../../domain/tournaments/tournament';
import type { AppState } from './app-state';

export function validAppState(state: AppState): boolean {
  const players = new Set(state.players.map(({ id }) => id));
  const teams = new Set(state.teams.map(({ id }) => id));
  if (
    players.size !== state.players.length ||
    teams.size !== state.teams.length ||
    !unique(state.tournaments.map(({ id }) => id))
  ) {
    return false;
  }
  if (
    state.teams.some(
      ({ playerIds }) => !unique(playerIds) || playerIds.some((id) => !players.has(id)),
    )
  ) {
    return false;
  }

  return state.tournaments.every((tournament) => {
    const singles = tournament.config.division === 'singles';
    if (tournament.lifecycle === 'draft') {
      return validEntries(tournament.entries, singles, players, teams);
    }
    return (
      tournament.participants.length >= 2 &&
      validParticipants(tournament, singles, players, teams) &&
      validPlan(tournament)
    );
  });
}

function validEntries(
  entries: readonly ParticipantEntry[],
  singles: boolean,
  players: ReadonlySet<string>,
  teams: ReadonlySet<string>,
): boolean {
  return (
    unique(entries.map(({ id }) => id)) &&
    unique(entries.map((entry) => (entry.kind === 'player' ? entry.playerId : entry.teamId))) &&
    unique(
      entries.flatMap((entry) =>
        entry.kind === 'player' ? [entry.playerId] : [...entry.playerIds],
      ),
    ) &&
    entries.every((entry) =>
      entry.kind === 'player'
        ? singles && players.has(entry.playerId)
        : !singles && teams.has(entry.teamId) && entry.playerIds.every((id) => players.has(id)),
    )
  );
}

function validParticipants(
  tournament: StartedTournament,
  singles: boolean,
  players: ReadonlySet<string>,
  teams: ReadonlySet<string>,
): boolean {
  const { participants } = tournament;
  function validSnapshot(participant: TournamentParticipant): boolean {
    const { source, tournamentId, playerIds, lineupSnapshot } = participant;
    return (
      tournamentId === tournament.id &&
      lineupSnapshot.length === playerIds.length &&
      lineupSnapshot.every(({ id }, index) => id === playerIds[index] && players.has(id)) &&
      (source.kind === 'player'
        ? singles && playerIds.length === 1 && playerIds[0] === source.playerId
        : !singles && playerIds.length === 2 && teams.has(source.teamId))
    );
  }
  return (
    unique(participants.map(({ id }) => id)) &&
    unique(
      participants.map(({ source }) =>
        source.kind === 'player' ? source.playerId : source.teamId,
      ),
    ) &&
    unique(participants.flatMap(({ playerIds }) => [...playerIds])) &&
    participants.every(validSnapshot)
  );
}

function validPlan(tournament: StartedTournament): boolean {
  const ids = tournament.participants.map(({ id }) => id);
  const regular = tournament.fixtures.filter(({ stage }) => stage !== 'tie-break');
  const tieBreaks = tournament.fixtures.slice(regular.length);
  const format = tournament.config.format;
  if (!unique(tournament.fixtures.map(({ id }) => id))) return false;
  if (regular.length !== initialFixtureCount(tournament.config, ids.length)) return false;
  if (tournament.fixtures.slice(0, regular.length).some(({ stage }) => stage === 'tie-break'))
    return false;

  const bracket =
    format.kind === 'single-elimination'
      ? planBracket(
          ids,
          regular.map(({ id }) => id),
          format.thirdPlace,
        )
      : undefined;
  if (bracket && !bracket.success) return false;
  const expected = bracket?.value ?? planRoundRobin(ids);
  if (
    expected.some((plan, index) => {
      const fixture = regular[index];
      return (
        !fixture ||
        fixture.stage !== plan.stage ||
        fixture.round !== plan.round ||
        !sameSource(fixture.sources.A, plan.sources.A) ||
        !sameSource(fixture.sources.B, plan.sources.B)
      );
    })
  ) {
    return false;
  }
  const view = projectTournament(tournament);
  if (!view.success || (tournament.lifecycle !== 'active' && !view.value.complete)) return false;
  if (view.value.kind === 'single-elimination') return tieBreaks.length === 0;
  return validTieBreaks(tieBreaks, view.value.standings.requiredTieBreaks);
}

function validTieBreaks(
  fixtures: readonly Fixture[],
  pairs: readonly (readonly [string, string])[],
): boolean {
  const used = new Set<number>();
  return fixtures.every(({ sources: { A, B } }) => {
    if (A.kind !== 'participant' || B.kind !== 'participant') return false;
    const index = pairs.findIndex((pair) => samePair(A.participantId, B.participantId, pair));
    if (index < 0 || used.has(index)) return false;
    used.add(index);
    return true;
  });
}

function sameSource(A: SlotSource, B: SlotSource): boolean {
  if (A.kind !== B.kind) return false;
  if (A.kind === 'bye') return true;
  if (A.kind === 'participant')
    return B.kind === 'participant' && A.participantId === B.participantId;
  return (B.kind === 'winner-of' || B.kind === 'loser-of') && A.fixtureId === B.fixtureId;
}

function unique(items: readonly string[]): boolean {
  return new Set(items).size === items.length;
}
