import type { Dart } from '../games/dart';
import { applyTurn, initializeGame, previewTurn } from '../games/game-engine';
import type { TurnInput } from '../games/turn-input';
import { err, ok } from '../shared/result';
import type { Result } from '../shared/result';
import type { BySide, Side } from '../shared/side';
import { validMatchSettings } from './match';
import type {
  LegRecord,
  MatchError,
  MatchParticipant,
  MatchPlay,
  MatchSettings,
  MatchView,
} from './match';
import { nextOpening, turnAt } from './turn-order';

export function startMatch(
  fixtureId: string,
  participants: BySide<MatchParticipant>,
  openingSide: Side,
  legId: string,
): Result<MatchPlay, MatchError> {
  if (!validLineup(participants)) return err('INVALID_LINEUP');
  if (legId.length === 0) return err('INVALID_LEG_ID');
  return ok({
    fixtureId,
    participants,
    legs: [{ id: legId, openingSide, openingPlayerIndexBySide: { A: 0, B: 0 }, turns: [] }],
  });
}

export function replayMatch(
  match: MatchPlay,
  settings: MatchSettings,
): Result<MatchView, MatchError> {
  if (!validLineup(match.participants)) return err('INVALID_LINEUP');
  const { legsToWin, game } = settings;
  if (!validMatchSettings(settings)) return err('INVALID_MATCH_SETTINGS');
  const firstLeg = match.legs[0];
  if (!firstLeg || (firstLeg.openingSide !== 'A' && firstLeg.openingSide !== 'B')) {
    return err('INVALID_HISTORY');
  }

  const legIds = new Set<string>();
  const legsWon = { A: 0, B: 0 };
  let opening = { openingSide: firstLeg.openingSide, openingPlayerIndexBySide: { A: 0, B: 0 } };
  for (const [index, leg] of match.legs.entries()) {
    if (
      leg.id.length === 0 ||
      legIds.has(leg.id) ||
      leg.openingSide !== opening.openingSide ||
      leg.openingPlayerIndexBySide.A !== opening.openingPlayerIndexBySide.A ||
      leg.openingPlayerIndexBySide.B !== opening.openingPlayerIndexBySide.B
    ) {
      return err('INVALID_HISTORY');
    }
    legIds.add(leg.id);

    let state = initializeGame(game);
    for (const [turnIndex, turn] of leg.turns.entries()) {
      const expected = turnAt(leg, match.participants, turnIndex);
      if (turn.side !== expected.side || turn.playerId !== expected.playerId) {
        return err('INVALID_HISTORY');
      }
      const result = applyTurn(state, turn.side, turn.input);
      if (!result.success) return err('INVALID_HISTORY');
      state = result.value.state;
    }

    const winner = state.winner;
    if (winner !== null) legsWon[winner] += 1;
    const complete = winner !== null && legsWon[winner] === legsToWin;
    if (index < match.legs.length - 1) {
      if (winner === null || complete) return err('INVALID_HISTORY');
      opening = nextOpening(leg, match.participants);
      continue;
    }

    const position = { leg, game: state, legsWon };
    if (winner !== null) {
      if (match.draft?.length) return err('INVALID_HISTORY');
      return complete
        ? ok({ ...position, status: 'completed', winner })
        : ok({ ...position, status: 'betweenLegs' });
    }

    const turn = turnAt(leg, match.participants, leg.turns.length);
    const draft = previewTurn(state, turn.side, match.draft ?? []);
    if (!draft.success) return err('INVALID_HISTORY');
    return ok({ ...position, ...turn, status: 'inProgress', draft: draft.value });
  }
  return err('INVALID_HISTORY');
}

export function registerDart(
  match: MatchPlay,
  settings: MatchSettings,
  dart: Dart,
  completion: 'manual' | 'automatic' = 'manual',
): Result<MatchPlay, MatchError> {
  const view = replayMatch(match, settings);
  if (!view.success) return view;
  if (view.value.status !== 'inProgress') return err('NO_ACTIVE_LEG');

  const draft = [...(match.draft ?? []), dart];
  const preview = previewTurn(view.value.game, view.value.side, draft);
  if (!preview.success) return preview;
  const updated = { ...match, draft };
  return completion === 'automatic' && preview.value.status !== 'incomplete'
    ? confirmTurn(updated, settings)
    : ok(updated);
}

export function undoLastDart(
  match: MatchPlay,
  settings: MatchSettings,
): Result<MatchPlay, MatchError> {
  if (match.draft?.length) return undoDraftDart(match);
  const input = match.legs.at(-1)?.turns.at(-1)?.input;
  if (input?.kind !== 'darts') return err('NOTHING_TO_UNDO');
  const reopened = undoLastConfirmedTurn(match, settings);
  if (!reopened.success) return reopened;
  return undoDraftDart({ ...reopened.value, draft: input.darts });
}

export function undoDraftDart(match: MatchPlay): Result<MatchPlay, MatchError> {
  if (!match.draft?.length) return err('NOTHING_TO_UNDO');
  const draft = match.draft.slice(0, -1);
  return ok({ ...match, draft: draft.length > 0 ? draft : undefined });
}

export function confirmTurn(
  match: MatchPlay,
  settings: MatchSettings,
  input?: TurnInput,
): Result<MatchPlay, MatchError> {
  const view = replayMatch(match, settings);
  if (!view.success) return view;
  if (view.value.status !== 'inProgress') return err('NO_ACTIVE_LEG');
  if (input && match.draft?.length) return err('DRAFT_IN_PROGRESS');

  const { game, side, playerId, leg } = view.value;
  const confirmedInput = input ?? { kind: 'darts', darts: match.draft ?? [] };
  const turn = applyTurn(game, side, confirmedInput);
  if (!turn.success) return turn;

  const updatedLeg = { ...leg, turns: [...leg.turns, { side, playerId, input: confirmedInput }] };
  return ok({ ...match, legs: [...match.legs.slice(0, -1), updatedLeg], draft: undefined });
}

export function startNextLeg(
  match: MatchPlay,
  settings: MatchSettings,
  legId: string,
): Result<MatchPlay, MatchError> {
  const view = replayMatch(match, settings);
  if (!view.success) return view;
  if (view.value.status === 'completed') return err('MATCH_ALREADY_FINISHED');
  if (view.value.status === 'inProgress') return err('LEG_IN_PROGRESS');
  if (legId.length === 0 || match.legs.some((leg) => leg.id === legId)) {
    return err('INVALID_LEG_ID');
  }

  const opening = nextOpening(view.value.leg, match.participants);
  return ok({ ...match, legs: [...match.legs, { id: legId, ...opening, turns: [] }] });
}

export function undoLastConfirmedTurn(
  match: MatchPlay,
  settings: MatchSettings,
): Result<MatchPlay, MatchError> {
  const view = replayMatch(match, settings);
  if (!view.success) return view;
  if (match.draft?.length) return err('DRAFT_IN_PROGRESS');

  const legs = [...match.legs];
  if (view.value.leg.turns.length === 0) legs.pop();
  const leg = legs.pop();
  if (!leg) return err('NOTHING_TO_UNDO');
  const reopened: LegRecord = { ...leg, turns: leg.turns.slice(0, -1) };
  return ok({ ...match, legs: [...legs, reopened] });
}

function validLineup({ A, B }: BySide<MatchParticipant>): boolean {
  const players = [...A.playerIds, ...B.playerIds];
  return (
    A.id !== B.id &&
    A.playerIds.length === B.playerIds.length &&
    (A.playerIds.length === 1 || A.playerIds.length === 2) &&
    new Set(players).size === players.length
  );
}
