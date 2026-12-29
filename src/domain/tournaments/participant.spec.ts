import { describe, expect, it } from 'vitest';
import { archivePlayer } from '../players/player';
import { archiveTeam } from '../teams/team';
import { resolveParticipants } from './participant';
import type { Directory, ParticipantEntry } from './participant';

const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), createdAt: 't' }));
const firstTeam = { id: 't1', name: 'First', playerIds: ['a', 'b', 'c'], createdAt: 't' };
const secondTeam = { id: 't2', name: 'Second', playerIds: ['b', 'c', 'd'], createdAt: 't' };
const directory: Directory = { players, teams: [firstTeam, secondTeam] };
const first = { id: 'one', kind: 'team', teamId: 't1', playerIds: ['b', 'a'] } as const;
const second = { id: 'two', kind: 'team', teamId: 't2', playerIds: ['c', 'd'] } as const;
const single = { id: 'solo', kind: 'player', playerId: 'a' } as const;

describe('Tournament registration', () => {
  it('snapshots names and the selected order of each pair', () => {
    expect(resolveParticipants('t', 'doubles', [first, second], directory)).toMatchObject({
      success: true,
      value: [
        {
          id: 'one',
          tournamentId: 't',
          source: { kind: 'team', teamId: 't1' },
          nameSnapshot: 'First',
          playerIds: ['b', 'a'],
          lineupSnapshot: [{ id: 'b', name: 'B' }, { id: 'a', name: 'A' }],
        },
        { id: 'two', playerIds: ['c', 'd'] },
      ],
    });
    expect(resolveParticipants('t', 'singles', [single], directory)).toMatchObject({
      success: true,
      value: [{ id: 'solo', nameSnapshot: 'A', playerIds: ['a'] }],
    });
  });

  it('rejects a registration for the wrong division or duplicate sources and IDs', () => {
    expect(resolveParticipants('t', 'singles', [first], directory)).toEqual({
      success: false,
      error: 'INVALID_DIVISION',
    });
    expect(resolveParticipants('t', 'singles', [single, { ...single, id: 'other' }], directory)).toEqual({
      success: false,
      error: 'DUPLICATE_PARTICIPANT',
    });
    expect(resolveParticipants('t', 'doubles', [first, { ...second, id: 'one' }], directory)).toEqual({
      success: false,
      error: 'DUPLICATE_PARTICIPANT',
    });
    expect(resolveParticipants('t', 'doubles', [first, { ...first, id: 'other' }], directory)).toEqual({
      success: false,
      error: 'DUPLICATE_PARTICIPANT',
    });
  });

  it.each([
    { pair: ['a', 'a'], error: 'INVALID_PAIR' },
    { pair: ['a', 'd'], error: 'INVALID_PAIR' },
  ] as const)('rejects the invalid pair $pair', ({ pair, error }) => {
    expect(resolveParticipants('t', 'doubles', [{ ...first, playerIds: pair }], directory)).toEqual({
      success: false,
      error,
    });
  });

  it('prevents one player from representing two teams even if both rosters contain them', () => {
    const overlapping: ParticipantEntry = { ...second, playerIds: ['b', 'd'] };
    expect(resolveParticipants('t', 'doubles', [first, overlapping], directory)).toEqual({
      success: false,
      error: 'DUPLICATE_PLAYER',
    });
  });

  it('rejects archived teams and archived players in a registered pair', () => {
    expect(
      resolveParticipants('t', 'doubles', [first], {
        ...directory,
        teams: [archiveTeam(firstTeam, 'archived')],
      }),
    ).toEqual({ success: false, error: 'TEAM_UNAVAILABLE' });
    expect(
      resolveParticipants('t', 'doubles', [first], {
        ...directory,
        players: players.map((player) => player.id === 'a' ? archivePlayer(player, 'archived') : player),
      }),
    ).toEqual({ success: false, error: 'PLAYER_UNAVAILABLE' });
  });
});
