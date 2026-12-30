import { describe, expect, it } from 'vitest';
import type { Dart } from '../games/dart';
import type { Result } from '../shared/result';
import type { BySide } from '../shared/side';
import type { MatchParticipant, MatchPlay, MatchSettings } from './match';
import {
  confirmTurn,
  registerDart,
  replayMatch,
  startMatch,
  startNextLeg,
  undoDraftDart,
  undoLastDart,
  undoLastConfirmedTurn,
} from './match-engine';

const singles: BySide<MatchParticipant> = {
  A: { id: 'a', playerIds: ['a1'] },
  B: { id: 'b', playerIds: ['b1'] },
};
const doubles: BySide<MatchParticipant> = {
  A: { id: 'a', playerIds: ['a1', 'a2'] },
  B: { id: 'b', playerIds: ['b1', 'b2'] },
};
const settings: MatchSettings = { game: { mode: '21', penaltyLimit: 1 }, legsToWin: 2 };
const miss: Dart = { kind: 'miss' };

function value<T>(result: Result<T, string>): T {
  if (!result.success) throw new Error(result.error);
  return result.value;
}

function score(match: MatchPlay, points: number, config = settings): MatchPlay {
  return value(confirmTurn(match, config, { kind: 'total', points }));
}

describe('MatchEngine', () => {
  it('automatically records the third dart and restores the first two on undo', () => {
    const match = value(startMatch('fixture', singles, 'A', 'leg1'));
    const first = value(registerDart(match, settings, miss, 'automatic'));
    const second = value(registerDart(first, settings, miss, 'automatic'));
    const third = value(registerDart(second, settings, miss, 'automatic'));
    expect(third.draft).toBeUndefined();
    expect(value(replayMatch(third, settings)).status).toBe('betweenLegs');
    expect(value(undoLastDart(third, settings))).toEqual(second);
    expect(value(undoLastDart(second, settings))).toEqual(first);
  });

  it('uses the selected opening side and rotates singles by side', () => {
    const match = value(startMatch('fixture', singles, 'B', 'leg1'));
    expect(value(replayMatch(match, settings))).toMatchObject({
      status: 'inProgress',
      side: 'B',
      playerId: 'b1',
    });
    expect(value(replayMatch(score(match, 21), settings))).toMatchObject({
      status: 'inProgress',
      side: 'A',
      playerId: 'a1',
    });
  });

  it('rotates both pairs and opening sides and stops at two leg wins', () => {
    const first = value(startMatch('fixture', doubles, 'A', 'leg1'));
    expect(startNextLeg(first, settings, 'leg2')).toEqual({
      success: false,
      error: 'LEG_IN_PROGRESS',
    });
    const firstFinished = [21, 21, 21, 0].reduce((match, points) => score(match, points), first);
    expect(firstFinished.legs[0]?.turns.map((turn) => turn.playerId)).toEqual([
      'a1',
      'b1',
      'a2',
      'b2',
    ]);
    expect(value(replayMatch(firstFinished, settings))).toMatchObject({
      status: 'betweenLegs',
      legsWon: { A: 1, B: 0 },
    });
    expect(startNextLeg(firstFinished, settings, 'leg1')).toEqual({
      success: false,
      error: 'INVALID_LEG_ID',
    });

    const second = value(startNextLeg(firstFinished, settings, 'leg2'));
    const secondFinished = [21, 21, 21, 0].reduce((match, points) => score(match, points), second);
    expect(secondFinished.legs[1]?.turns.map((turn) => turn.playerId)).toEqual([
      'b2',
      'a2',
      'b1',
      'a1',
    ]);
    const third = value(startNextLeg(secondFinished, settings, 'leg3'));
    const finished = score(score(third, 21), 0);
    expect(finished.legs[2]?.turns.map((turn) => turn.playerId)).toEqual(['a1', 'b1']);
    expect(value(replayMatch(finished, settings))).toMatchObject({
      status: 'completed',
      legsWon: { A: 2, B: 1 },
      winner: 'A',
    });
    expect(startNextLeg(finished, settings, 'leg4')).toEqual({
      success: false,
      error: 'MATCH_ALREADY_FINISHED',
    });
    expect(
      replayMatch({ ...finished, legs: [...finished.legs, ...third.legs.slice(-1)] }, settings),
    ).toEqual({ success: false, error: 'INVALID_HISTORY' });
  });

  it('keeps draft darts separate from the history and confirms one approach', () => {
    const original = value(startMatch('fixture', singles, 'A', 'leg1'));
    const drafted = value(registerDart(original, settings, miss));
    expect(value(replayMatch(drafted, settings))).toMatchObject({
      status: 'inProgress',
      draft: { status: 'incomplete' },
    });
    expect(drafted.legs[0]?.turns).toEqual([]);
    expect(confirmTurn(drafted, settings)).toEqual({ success: false, error: 'INVALID_TURN' });
    expect(confirmTurn(drafted, settings, { kind: 'total', points: 21 })).toEqual({
      success: false,
      error: 'DRAFT_IN_PROGRESS',
    });
    expect(value(undoDraftDart(drafted)).draft).toBeUndefined();
    expect(original.draft).toBeUndefined();

    const completeDraft = [miss, miss].reduce(
      (match, dart) => value(registerDart(match, settings, dart)),
      drafted,
    );
    expect(value(replayMatch(completeDraft, settings))).toMatchObject({
      status: 'inProgress',
      draft: { status: 'terminal' },
      legsWon: { A: 0, B: 0 },
    });
    const confirmed = value(confirmTurn(completeDraft, settings));
    expect(confirmed.draft).toBeUndefined();
    expect(confirmed.legs[0]?.turns).toHaveLength(1);
    expect(value(replayMatch(confirmed, settings))).toMatchObject({
      status: 'betweenLegs',
      legsWon: { A: 0, B: 1 },
    });
  });

  it('reopens a leg after undo, including when a later empty leg is already open', () => {
    const first = value(startMatch('fixture', singles, 'A', 'leg1'));
    const won = score(first, 0);
    const second = value(startNextLeg(won, settings, 'leg2'));
    expect(value(undoLastConfirmedTurn(second, settings))).toEqual(first);
    expect(value(undoLastConfirmedTurn(won, settings))).toEqual(first);
    expect(undoLastConfirmedTurn(first, settings)).toEqual({
      success: false,
      error: 'NOTHING_TO_UNDO',
    });
    const oneLegSettings = { ...settings, legsToWin: 1 };
    expect(value(replayMatch(won, oneLegSettings))).toMatchObject({ status: 'completed' });
    expect(value(undoLastConfirmedTurn(won, oneLegSettings))).toEqual(first);
  });

  it('replays 501 totals and a terminal draft, which can be corrected before confirmation', () => {
    const config: MatchSettings = { game: { mode: '501' }, legsToWin: 1 };
    const started = value(startMatch('fixture', singles, 'A', 'leg1'));
    const match = [180, 0, 180, 0, 101, 0].reduce(
      (play, points) => score(play, points, config),
      started,
    );
    const double20: Dart = { kind: 'number', sector: 20, multiplier: 2 };
    const drafted = value(registerDart(match, config, double20));
    const restored = structuredClone(drafted);
    expect(value(replayMatch(restored, config))).toMatchObject({
      status: 'inProgress',
      game: { remaining: { A: 40, B: 501 } },
      draft: { status: 'terminal', outcome: { winner: 'A' } },
    });
    expect(replayMatch(restored, config)).toEqual(replayMatch(drafted, config));
    expect(registerDart(restored, config, miss)).toEqual({ success: false, error: 'INVALID_TURN' });
    expect(value(confirmTurn(restored, config)).legs[0]?.turns.at(-1)?.input).toEqual({
      kind: 'darts',
      darts: [double20],
    });
    expect(value(undoDraftDart(restored))).toEqual(match);
    const bust = value(
      confirmTurn(match, config, {
        kind: 'darts',
        darts: [
          { kind: 'number', sector: 20, multiplier: 1 },
          { kind: 'number', sector: 20, multiplier: 1 },
        ],
      }),
    );
    expect(value(replayMatch(bust, config))).toMatchObject({
      status: 'inProgress',
      side: 'B',
      game: { remaining: { A: 40, B: 501 } },
    });
  });

  it('ends a Cricket match after the deciding approach', () => {
    const config: MatchSettings = { game: { mode: 'cricket' }, legsToWin: 1 };
    const started = value(startMatch('fixture', singles, 'A', 'leg1'));
    const triple = (sector: number): Dart => ({ kind: 'number', sector, multiplier: 3 });
    const approaches: readonly (readonly Dart[])[] = [
      [triple(20), triple(19), triple(18)],
      [miss, miss, miss],
      [triple(17), triple(16), triple(15)],
      [miss, miss, miss],
      [{ kind: 'bull', multiplier: 2 }, { kind: 'bull', multiplier: 1 }],
    ];
    const finished = approaches.reduce(
      (match, darts) => value(confirmTurn(match, config, { kind: 'darts', darts })),
      started,
    );
    expect(value(replayMatch(finished, config))).toMatchObject({
      status: 'completed',
      winner: 'A',
      legsWon: { A: 1, B: 0 },
    });
  });

  it('rejects duplicate players, invalid settings, and impossible histories', () => {
    expect(
      startMatch('fixture', { ...singles, B: { id: 'b', playerIds: ['a1'] } }, 'A', 'leg1'),
    ).toEqual({ success: false, error: 'INVALID_LINEUP' });
    const started = value(startMatch('fixture', singles, 'A', 'leg1'));
    expect(replayMatch(started, { ...settings, legsToWin: 0 })).toEqual({
      success: false,
      error: 'INVALID_MATCH_SETTINGS',
    });
    const leg = value(replayMatch(started, settings)).leg;
    const wrongPlayer: MatchPlay = {
      ...started,
      legs: [
        { ...leg, turns: [{ side: 'A', playerId: 'b1', input: { kind: 'total', points: 21 } }] },
      ],
    };
    expect(replayMatch(wrongPlayer, settings)).toEqual({
      success: false,
      error: 'INVALID_HISTORY',
    });
    expect(
      replayMatch({ ...started, legs: [leg, { ...leg, id: 'leg2', openingSide: 'B' }] }, settings),
    ).toEqual({ success: false, error: 'INVALID_HISTORY' });
    expect(replayMatch({ ...started, draft: [miss, miss, miss, miss] }, settings)).toEqual({
      success: false,
      error: 'INVALID_HISTORY',
    });
  });
});
