import { err, ok } from '../shared/result';
import type { Result } from '../shared/result';
import type { Side } from '../shared/side';
import { readDartPoints } from './dart';
import type { Dart } from './dart';
import type { GameError, TurnOutcome } from './game-rules';

export interface TurnPreview<S> {
  readonly status: 'incomplete' | 'ready' | 'terminal';
  readonly outcome: TurnOutcome<S>;
}

export function evaluateDartTurn<S extends { readonly winner: Side | null }>(
  state: S,
  darts: readonly Dart[],
  applyDart: (previous: S, dart: Dart, points: number) => TurnOutcome<S>,
): Result<TurnPreview<S>, GameError> {
  if (state.winner !== null) return err('LEG_ALREADY_FINISHED');
  if (darts.length > 3) return err('INVALID_TURN');

  let outcome: TurnOutcome<S> = { state, resolution: 'normal', winner: null };
  for (const dart of darts) {
    if (outcome.resolution !== 'normal') return err('INVALID_TURN');
    const points = readDartPoints(dart);
    if (!points.success) return points;
    outcome = applyDart(outcome.state, dart, points.value);
  }

  const status =
    outcome.resolution !== 'normal' ? 'terminal' : darts.length === 3 ? 'ready' : 'incomplete';
  return ok({ status, outcome });
}

export function confirmDartTurn<S>(
  preview: Result<TurnPreview<S>, GameError>,
): Result<TurnOutcome<S>, GameError> {
  if (!preview.success) return preview;
  if (preview.value.status === 'incomplete') return err('INVALID_TURN');
  return ok(preview.value.outcome);
}
