import { describe, expect, it } from 'vitest';
import { applyCommand } from '../../application/app-command';
import type { AppCommand } from '../../application/app-command';
import { emptyState } from '../../application/persistence/app-state';
import type { AppState } from '../../application/persistence/app-state';
import { encodeState } from './state-envelope';
import { decodeState } from './state-json';

const time = '2026-12-29T12:00:00.000Z';
const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;

function apply(state: AppState, command: AppCommand): AppState {
  const result = applyCommand(state, command);
  if (!result.success || result.value.kind !== 'save') throw new Error('Expected a state update');
  return result.value.state;
}

function activeMatch(): AppState {
  let state = emptyState();
  for (const index of [1, 2]) {
    state = apply(state, { type: 'player.add', id: id(index), name: `Игрок ${index}`, time });
  }
  state = apply(state, {
    type: 'tournament.add',
    id: id(3),
    name: 'Кубок',
    config: {
      division: 'singles',
      format: { kind: 'round-robin' },
      game: { mode: '21', penaltyLimit: 7 },
      legsToWin: 1,
    },
    entries: [
      { kind: 'player', id: id(4), playerId: id(1) },
      { kind: 'player', id: id(5), playerId: id(2) },
    ],
  });
  state = apply(state, { type: 'tournament.start', id: id(3), fixtureIds: [id(6)] });
  state = apply(state, {
    type: 'match',
    id: id(3),
    fixtureId: id(6),
    action: { kind: 'open', opening: 'A', legId: id(7) },
  });
  return apply(state, {
    type: 'match',
    id: id(3),
    fixtureId: id(6),
    action: { kind: 'dart', dart: { kind: 'miss' } },
  });
}

describe('Portable state JSON', () => {
  it('preserves a draft and completed history through migration and future statistics through edits', () => {
    const match = activeMatch();
    const command = { type: 'match', id: id(3), fixtureId: id(6) } as const;
    let finished = apply(match, { ...command, action: { kind: 'undoDart' } });
    for (let turn = 0; turn < 17; turn++) {
      finished = apply(finished, { ...command, action: { kind: 'total', points: 0 } });
    }
    finished = apply(finished, { type: 'tournament.finish', id: id(3) });
    for (const original of [match, finished]) {
      const legacy = JSON.stringify({
        schemaVersion: 1,
        updatedAt: time,
        data: { ...original, statistics: undefined },
      });
      expect(decodeState(legacy)).toEqual({ success: true, value: original });
    }
    const statistics = { byPlayer: { [id(1)]: { visits: 9, totals: [0, 0] } } };
    const edited = apply(
      { ...finished, statistics },
      { type: 'player.rename', id: id(1), name: 'Анна' },
    );
    expect(decodeState(encodeState(edited, time))).toEqual({
      success: true,
      value: { ...edited, statistics },
    });
  });

  it('rounds a legacy draft up to three complete eggs when starting it', () => {
    expect(activeMatch().tournaments[0]?.config.game).toEqual({ mode: '21', penaltyLimit: 9 });
  });

  it('restores a running match, an unfinished approach and a historical lineup', () => {
    const state = apply(activeMatch(), { type: 'player.rename', id: id(1), name: 'Новое имя' });
    const restored = decodeState(encodeState(state, time));
    expect(restored).toEqual({ success: true, value: state });
    expect(restored).toMatchObject({
      value: {
        tournaments: [
          {
            participants: [{ nameSnapshot: 'Игрок 1' }, { nameSnapshot: 'Игрок 2' }],
            fixtures: [{ play: { draft: [{ kind: 'miss' }] } }],
          },
        ],
      },
    });
  });

  it('rejects invalid JSON, an unknown version and fields that try to supply a derived score', () => {
    expect(decodeState('{')).toEqual({ success: false, error: 'INVALID_JSON' });
    expect(decodeState('{"schemaVersion":3}')).toEqual({
      success: false,
      error: 'UNSUPPORTED_VERSION',
    });
    const state = activeMatch();
    const tournament = state.tournaments[0];
    if (!tournament || tournament.lifecycle === 'draft')
      throw new Error('Expected active tournament');
    const fixture = tournament.fixtures[0];
    if (!fixture?.play) throw new Error('Expected an open match');
    const spoof = { ...fixture, play: { ...fixture.play, winner: 'A' } };
    const changed = { ...state, tournaments: [{ ...tournament, fixtures: [spoof] }] };
    expect(decodeState(encodeState(changed, time))).toEqual({
      success: false,
      error: 'INVALID_DATA',
    });
  });

  it('rejects dangling and duplicate IDs, a modified schedule, and a turn played by the wrong side', () => {
    const state = activeMatch();
    const errors = { success: false, error: 'INVALID_DATA' };
    expect(decodeState(encodeState({ ...state, players: [] }, time))).toEqual(errors);
    expect(
      decodeState(encodeState({ ...state, players: [...state.players, ...state.players] }, time)),
    ).toEqual(errors);

    const tournament = state.tournaments[0];
    if (!tournament || tournament.lifecycle === 'draft')
      throw new Error('Expected active tournament');
    const fixture = tournament.fixtures[0];
    const play = fixture?.play;
    const leg = play?.legs[0];
    if (!fixture || !play || !leg) throw new Error('Expected an open match');
    const badRound = { ...fixture, round: 99 };
    expect(
      decodeState(
        encodeState({ ...state, tournaments: [{ ...tournament, fixtures: [badRound] }] }, time),
      ),
    ).toEqual(errors);
    const wrongTurn = {
      ...leg,
      turns: [{ side: 'B', playerId: id(2), input: { kind: 'total', points: 21 } } as const],
    };
    const wrongPlay = { ...fixture, play: { ...play, legs: [wrongTurn] } };
    expect(
      decodeState(
        encodeState({ ...state, tournaments: [{ ...tournament, fixtures: [wrongPlay] }] }, time),
      ),
    ).toEqual(errors);
  });
});
