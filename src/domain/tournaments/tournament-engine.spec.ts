import { describe, expect, it } from 'vitest';
import {
  confirmTurn,
  replayMatch,
  startNextLeg,
  undoLastConfirmedTurn,
} from '../matches/match-engine';
import type { MatchPlay } from '../matches/match';
import { archivePlayer } from '../players/player';
import type { Result } from '../shared/result';
import type { Side } from '../shared/side';
import type { Directory, ParticipantEntry } from './participant';
import {
  completeTournament,
  openTournamentMatch,
  projectTournament,
  saveTournamentMatch,
  scheduleTieBreak,
} from './tournament-engine';
import {
  archiveTournament,
  createTournament,
  editTournamentDraft,
  initialFixtureCount,
  restoreTournament,
  startTournament,
} from './tournament';
import type { StartedTournament, TournamentConfig } from './tournament';

const ids = [...'abcdefgh'];
const directory: Directory = {
  players: ids.map((id) => ({ id, name: id.toUpperCase(), createdAt: 'created' })),
  teams: [],
};
const roundRobin: TournamentConfig['format'] = { kind: 'round-robin' };
const bracket: TournamentConfig['format'] = { kind: 'single-elimination', thirdPlace: false };

function value<T>(result: Result<T, string>): T {
  if (!result.success) throw new Error(result.error);
  return result.value;
}

function prepared(format: TournamentConfig['format'], count: number, legsToWin = 1) {
  const config: TournamentConfig = {
    division: 'singles',
    format,
    game: { mode: '21', penaltyLimit: 1 },
    legsToWin,
  };
  const draft = value(createTournament('tournament', ' Cup ', config));
  const entries = ids.slice(0, count).map(
    (id): ParticipantEntry => ({ id, kind: 'player', playerId: id }),
  );
  const fixtureIds = Array.from(
    { length: initialFixtureCount(config, count) },
    (_, index) => `f${index + 1}`,
  );
  return {
    draft: value(editTournamentDraft(draft, draft.name, config, entries, directory)),
    fixtureIds,
  };
}

function started(format: TournamentConfig['format'], count: number, legsToWin = 1) {
  const { draft, fixtureIds } = prepared(format, count, legsToWin);
  return value(startTournament(draft, directory, fixtureIds));
}

function save(tournament: StartedTournament, play: MatchPlay): StartedTournament {
  const result = value(saveTournamentMatch(tournament, play));
  if (result.kind !== 'applied') throw new Error('Unexpected reset');
  return result.tournament;
}

function winLeg(tournament: StartedTournament, play: MatchPlay, winner: Side): MatchPlay {
  const leg = play.legs.at(-1);
  if (!leg) throw new Error('Missing leg');
  if (leg.openingSide === winner) {
    play = value(confirmTurn(play, tournament.config, { kind: 'total', points: 21 }));
  }
  return value(confirmTurn(play, tournament.config, { kind: 'total', points: 0 }));
}

function finish(tournament: StartedTournament, fixtureId: string, winner: Side): StartedTournament {
  let play = value(openTournamentMatch(tournament, fixtureId, winner === 'A' ? 'B' : 'A', 'leg1'));
  for (let count = 0; count < tournament.config.legsToWin; count += 1) {
    if (count > 0) play = value(startNextLeg(play, tournament.config, `leg${count + 1}`));
    play = winLeg(tournament, play, winner);
  }
  return save(tournament, play);
}

function fixturePlay(tournament: StartedTournament, id: string): MatchPlay {
  const play = tournament.fixtures.find((fixture) => fixture.id === id)?.play;
  if (!play) throw new Error(`Missing play for ${id}`);
  return play;
}

describe('Tournament lifecycle', () => {
  it('checks the minimum field, fixture IDs, draw order and current registration at start', () => {
    const { draft, fixtureIds } = prepared(bracket, 4);
    expect(startTournament({ ...draft, name: '' }, directory, fixtureIds)).toEqual({
      success: false,
      error: 'EMPTY_NAME',
    });
    expect(startTournament({ ...draft, entries: draft.entries.slice(0, 1) }, directory, [])).toEqual({
      success: false,
      error: 'NOT_ENOUGH_PARTICIPANTS',
    });
    expect(startTournament(draft, directory, ['repeated', 'repeated', 'third'])).toEqual({
      success: false,
      error: 'INVALID_FIXTURE_IDS',
    });
    expect(startTournament(draft, directory, fixtureIds, ['a', 'b', 'c', 'a'])).toEqual({
      success: false,
      error: 'INVALID_DRAW_ORDER',
    });
    expect(startTournament(draft, directory, fixtureIds, ['a', 'b', 'c', 'x'])).toEqual({
      success: false,
      error: 'INVALID_DRAW_ORDER',
    });
    const changed = {
      ...directory,
      players: directory.players.map((player) => player.id === 'a' ? archivePlayer(player, 'later') : player),
    };
    expect(startTournament(draft, changed, fixtureIds)).toEqual({
      success: false,
      error: 'PLAYER_UNAVAILABLE',
    });
  });

  it('preserves the draw and saved names and locks edits after activation', () => {
    const { draft, fixtureIds } = prepared(bracket, 4);
    const active = value(startTournament(draft, directory, fixtureIds, ['d', 'c', 'b', 'a']));
    expect(active.name).toBe('Cup');
    expect(active.participants.map(({ id }) => id)).toEqual(['d', 'c', 'b', 'a']);
    const renamed = {
      ...directory,
      players: directory.players.map((player) => ({ ...player, name: 'New' })),
    };
    expect(editTournamentDraft(active, 'New cup', draft.config, draft.entries, renamed)).toEqual({
      success: false,
      error: 'TOURNAMENT_LOCKED',
    });
    expect(active.participants.map(({ nameSnapshot }) => nameSnapshot)).toEqual(['D', 'C', 'B', 'A']);
    expect(completeTournament(active)).toEqual({ success: false, error: 'TOURNAMENT_INCOMPLETE' });
  });

  it('validates the name and match settings and archives a finished cup', () => {
    const { draft } = prepared(bracket, 2);
    expect(createTournament('t', '', draft.config)).toEqual({ success: false, error: 'EMPTY_NAME' });
    expect(createTournament('t', 'Cup', { ...draft.config, legsToWin: 0 })).toEqual({
      success: false,
      error: 'INVALID_MATCH_SETTINGS',
    });
    const active = started(bracket, 2);
    expect(archiveTournament(active)).toEqual({ success: false, error: 'INVALID_LIFECYCLE' });
    const finished = value(completeTournament(finish(active, 'f1', 'A')));
    const archived = value(archiveTournament(finished));
    expect(archived.lifecycle).toBe('archived');
    expect(saveTournamentMatch(archived, fixturePlay(finished, 'f1'))).toEqual({
      success: false,
      error: 'INVALID_LIFECYCLE',
    });
    expect(value(restoreTournament(archived))).toEqual(finished);
  });

  it('opens a doubles match from its saved pair after the current roster has changed', () => {
    const config: TournamentConfig = {
      ...prepared(roundRobin, 2).draft.config,
      division: 'doubles',
    };
    const draft = value(createTournament('cup', 'Pairs', config));
    const teams = [
      { id: 'one', name: 'First', playerIds: ['a', 'b', 'e'], createdAt: 'created' },
      { id: 'two', name: 'Second', playerIds: ['c', 'd'], createdAt: 'created' },
    ];
    const entries: readonly ParticipantEntry[] = [
      { id: 'first', kind: 'team', teamId: 'one', playerIds: ['b', 'a'] },
      { id: 'second', kind: 'team', teamId: 'two', playerIds: ['d', 'c'] },
    ];
    const withEntries = value(
      editTournamentDraft(draft, draft.name, config, entries, { ...directory, teams }),
    );
    const active = value(startTournament(withEntries, { ...directory, teams }, ['match']));
    const changed = teams[0]?.playerIds.splice(0, 3, 'f', 'g');
    expect(changed).toEqual(['a', 'b', 'e']);

    const play = value(openTournamentMatch(active, 'match', 'A', 'leg1'));
    expect(play.participants).toEqual({
      A: { id: 'first', playerIds: ['b', 'a'] },
      B: { id: 'second', playerIds: ['d', 'c'] },
    });
    expect(value(replayMatch(play, config))).toMatchObject({ status: 'inProgress', playerId: 'b' });
  });
});

describe('Single elimination', () => {
  it.each([
    { count: 2, slots: 1, byes: 0 },
    { count: 3, slots: 3, byes: 1 },
    { count: 6, slots: 7, byes: 2 },
    { count: 8, slots: 7, byes: 0 },
  ])('projects $slots fixtures and $byes automatic advances for $count participants', ({ count, slots, byes }) => {
    let tournament = started(bracket, count);
    const position = value(projectTournament(tournament));
    const freeAdvances = position.fixtures.filter((fixture) => fixture.status === 'bye');
    expect(position.fixtures).toHaveLength(slots);
    expect(freeAdvances).toHaveLength(byes);
    for (const bye of freeAdvances) {
      expect(bye.fixture.play).toBeUndefined();
      expect(openTournamentMatch(tournament, bye.fixture.id, 'A', 'leg1')).toEqual({
        success: false,
        error: 'FIXTURE_NOT_READY',
      });
    }
    for (const { id } of tournament.fixtures) {
      const ready = value(projectTournament(tournament)).fixtures.find(({ fixture }) => fixture.id === id);
      if (ready?.status === 'ready') tournament = finish(tournament, id, 'A');
    }
    const final = value(projectTournament(tournament));
    expect(final.fixtures.filter(({ status }) => status === 'completed')).toHaveLength(count - 1);
    expect(final).toMatchObject({
      kind: 'single-elimination',
      complete: true,
      podium: [{ place: 1 }, { place: 2 }],
    });
  });

  it('uses the two semifinal losers for an optional third-place match', () => {
    const format = { ...bracket, thirdPlace: true };
    expect(started(format, 3).fixtures.some(({ stage }) => stage === 'third-place')).toBe(false);
    let tournament = started(format, 4);
    tournament = finish(finish(tournament, 'f1', 'A'), 'f2', 'A');
    const medalMatches = value(projectTournament(tournament)).fixtures.slice(-2);
    expect(medalMatches).toMatchObject([
      { status: 'ready', participantIds: { A: 'a', B: 'c' } },
      { status: 'ready', participantIds: { A: 'b', B: 'd' } },
    ]);
    tournament = finish(tournament, 'f3', 'A');
    expect(completeTournament(tournament)).toEqual({ success: false, error: 'TOURNAMENT_INCOMPLETE' });
    tournament = finish(tournament, 'f4', 'B');
    expect(value(projectTournament(tournament))).toMatchObject({
      complete: true,
      podium: [
        { place: 1, participantId: 'a' },
        { place: 2, participantId: 'c' },
        { place: 3, participantId: 'd' },
      ],
    });
  });

  it('asks for confirmation before resetting affected results and drafts across rounds', () => {
    let tournament = started({ ...bracket, thirdPlace: true }, 8);
    for (const id of ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7']) {
      tournament = finish(tournament, id, 'A');
    }
    const bronze = value(openTournamentMatch(tournament, 'f8', 'A', 'leg1'));
    tournament = save(tournament, { ...bronze, draft: [{ kind: 'miss' }] });
    const original = fixturePlay(tournament, 'f1');
    const reopened = value(undoLastConfirmedTurn(original, tournament.config));
    expect(value(saveTournamentMatch(tournament, reopened))).toEqual({
      kind: 'confirmationRequired',
      resetFixtureIds: ['f5', 'f7', 'f8'],
    });
    expect(value(saveTournamentMatch(tournament, reopened, ['f5', 'f7']))).toEqual({
      kind: 'confirmationRequired',
      resetFixtureIds: ['f5', 'f7', 'f8'],
    });
    expect(fixturePlay(tournament, 'f1')).toEqual(original);
    expect(fixturePlay(tournament, 'f8').draft).toEqual([{ kind: 'miss' }]);

    const replacement = winLeg(tournament, reopened, 'B');
    const applied = value(saveTournamentMatch(tournament, replacement, ['f5', 'f7', 'f8']));
    if (applied.kind !== 'applied') throw new Error('Expected the accepted correction');
    const corrected = value(projectTournament(applied.tournament));
    expect(fixturePlay(applied.tournament, 'f6')).toEqual(fixturePlay(tournament, 'f6'));
    expect(corrected.fixtures.slice(4)).toMatchObject([
      { status: 'ready', participantIds: { A: 'b', B: 'c' } },
      { status: 'completed' },
      { status: 'awaitingParticipants' },
      { status: 'awaitingParticipants' },
    ]);
    for (const id of ['f5', 'f7', 'f8']) {
      expect(applied.tournament.fixtures.find((fixture) => fixture.id === id)?.play).toBeUndefined();
    }
  });

  it('preserves medal results when a corrected score keeps the same semifinal winner', () => {
    let tournament = started({ ...bracket, thirdPlace: true }, 4, 2);
    for (const id of ['f1', 'f2', 'f3', 'f4']) tournament = finish(tournament, id, 'A');
    const completed = value(completeTournament(tournament));
    const partiallyReopened = value(
      undoLastConfirmedTurn(fixturePlay(completed, 'f1'), completed.config),
    );
    const reopened = value(undoLastConfirmedTurn(partiallyReopened, completed.config));
    const lostLeg = winLeg(completed, reopened, 'B');
    const decidingLeg = value(startNextLeg(lostLeg, completed.config, 'leg3'));
    const corrected = save(completed, winLeg(completed, decidingLeg, 'A'));
    expect(corrected.lifecycle).toBe('completed');
    expect(value(projectTournament(corrected)).fixtures[0]).toMatchObject({ legsWon: { A: 2, B: 1 } });
    expect(fixturePlay(corrected, 'f3')).toEqual(fixturePlay(completed, 'f3'));
    expect(fixturePlay(corrected, 'f4')).toEqual(fixturePlay(completed, 'f4'));
  });

  it('rejects history assigned to the wrong side of a fixture', () => {
    const tournament = started(bracket, 2);
    const play = value(openTournamentMatch(tournament, 'f1', 'A', 'leg1'));
    const swapped = { ...play, participants: { A: play.participants.B, B: play.participants.A } };
    expect(saveTournamentMatch(tournament, swapped)).toEqual({
      success: false,
      error: 'INVALID_MATCH_HISTORY',
    });
  });
});

describe('Round-robin standings', () => {
  function recordWinners(tournament: StartedTournament, winners: readonly string[]) {
    const byPair = new Map(winners.map(([winner, loser]) => [[winner, loser].sort().join(''), winner]));
    for (const fixture of tournament.fixtures) {
      const { A, B } = fixture.sources;
      if (A.kind !== 'participant' || B.kind !== 'participant') throw new Error('Expected seeds');
      const winner = byPair.get([A.participantId, B.participantId].sort().join(''));
      if (!winner) throw new Error('Missing winner');
      tournament = finish(tournament, fixture.id, winner === A.participantId ? 'A' : 'B');
    }
    return tournament;
  }

  it('counts completed matches, leg difference and head-to-head results', () => {
    let tournament = started(roundRobin, 2, 2);
    const first = value(openTournamentMatch(tournament, 'f1', 'B', 'leg1'));
    tournament = save(tournament, winLeg(tournament, first, 'A'));
    expect(value(projectTournament(tournament))).toMatchObject({
      standings: { regularComplete: false, rows: [{ matchesPlayed: 0 }, { matchesPlayed: 0 }] },
    });
    const second = value(startNextLeg(fixturePlay(tournament, 'f1'), tournament.config, 'leg2'));
    tournament = save(tournament, winLeg(tournament, second, 'A'));
    expect(value(projectTournament(tournament))).toMatchObject({
      complete: true,
      standings: {
        rows: [
          {
            participantId: 'a',
            place: 1,
            matchesPlayed: 1,
            wins: 1,
            losses: 0,
            legsFor: 2,
            legsAgainst: 0,
            legDifference: 2,
          },
          {
            participantId: 'b',
            place: 2,
            matchesPlayed: 1,
            wins: 0,
            losses: 1,
            legsFor: 0,
            legsAgainst: 2,
            legDifference: -2,
          },
        ],
      },
    });

    const multiple = recordWinners(started(roundRobin, 6), [
      'ab', 'ac', 'da', 'ae', 'fa', 'bc', 'bd', 'eb', 'bf', 'cd', 'ce', 'cf', 'de', 'df', 'ef',
    ]);
    expect(value(projectTournament(multiple))).toMatchObject({
      complete: false,
      standings: {
        requiredTieBreaks: [['a', 'b'], ['c', 'd']],
        rows: [
          { participantId: 'a', place: 1, wins: 3 },
          { participantId: 'b', place: 1, wins: 3 },
          { participantId: 'c', place: 3, wins: 3 },
          { participantId: 'd', place: 3, wins: 3 },
          { participantId: 'e', place: 5, wins: 2 },
          { participantId: 'f', place: 6, wins: 1 },
        ],
      },
    });
  });

  it('uses one supplemental match per tied pair without counting it in regular statistics', () => {
    let tournament = recordWinners(started(roundRobin, 6), [
      'ab', 'ac', 'da', 'ae', 'fa', 'bc', 'bd', 'eb', 'bf', 'cd', 'ce', 'cf', 'de', 'df', 'ef',
    ]);
    tournament = value(scheduleTieBreak(tournament, 'tie1', ['a', 'b']));
    expect(scheduleTieBreak(tournament, 'another', ['b', 'a'])).toEqual({
      success: false,
      error: 'TIE_BREAK_NOT_REQUIRED',
    });
    tournament = value(scheduleTieBreak(tournament, 'tie2', ['c', 'd']));
    tournament = finish(finish(tournament, 'tie1', 'B'), 'tie2', 'B');
    expect(value(projectTournament(tournament))).toMatchObject({
      complete: true,
      standings: {
        rows: [
          { participantId: 'b', place: 1, matchesPlayed: 5, wins: 3, losses: 2, legsFor: 3 },
          { participantId: 'a', place: 2, matchesPlayed: 5, wins: 3, losses: 2 },
          { participantId: 'd', place: 3, matchesPlayed: 5, wins: 3, losses: 2 },
          { participantId: 'c', place: 4, matchesPlayed: 5, wins: 3, losses: 2 },
          { participantId: 'e' },
          { participantId: 'f' },
        ],
      },
    });
    const completed = value(completeTournament(tournament));
    const pending = value(undoLastConfirmedTurn(fixturePlay(completed, 'f1'), completed.config));
    expect(value(saveTournamentMatch(completed, pending))).toEqual({
      kind: 'confirmationRequired',
      resetFixtureIds: ['tie1', 'tie2'],
    });
    const result = value(saveTournamentMatch(completed, pending, ['tie1', 'tie2']));
    if (result.kind !== 'applied') throw new Error('Expected confirmation to be accepted');
    expect(result.tournament.lifecycle).toBe('active');
    expect(result.tournament.fixtures).toHaveLength(15);
    expect(fixturePlay(result.tournament, 'f2')).toEqual(fixturePlay(completed, 'f2'));
  });

  it('keeps three-way ties unresolved and blocks completion', () => {
    const tournament = recordWinners(started(roundRobin, 3), ['ab', 'bc', 'ca']);
    expect(value(projectTournament(tournament))).toMatchObject({
      complete: false,
      standings: { regularComplete: true, requiredTieBreaks: [], unresolvedTies: [['a', 'b', 'c']] },
    });
    expect(scheduleTieBreak(tournament, 'tie', ['a', 'b'])).toEqual({
      success: false,
      error: 'TIE_BREAK_NOT_REQUIRED',
    });
    expect(completeTournament(tournament)).toEqual({
      success: false,
      error: 'TOURNAMENT_INCOMPLETE',
    });
  });
});
