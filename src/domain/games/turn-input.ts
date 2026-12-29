import { dartPoints } from './dart';
import type { Dart } from './dart';
import type { Result } from '../shared/result';
import { err, ok } from '../shared/result';

export type TurnInput =
  | { readonly kind: 'darts'; readonly darts: readonly Dart[] }
  | { readonly kind: 'total'; readonly points: number };

// Each approach total must be the sum of three physically legal darts.
const dartScores = new Set<number>([0, 25, 50]);
for (let sector = 1; sector <= 20; sector += 1) {
  for (const multiplier of [1, 2, 3]) dartScores.add(sector * multiplier);
}
const possibleTotals = new Set<number>();
for (const a of dartScores) {
  for (const b of dartScores) {
    for (const c of dartScores) possibleTotals.add(a + b + c);
  }
}

export function isPossibleTurnTotal(points: number): boolean {
  return Number.isInteger(points) && possibleTotals.has(points);
}

export function completeTurnPoints(
  input: TurnInput,
): Result<number, 'INVALID_DART' | 'INVALID_TURN'> {
  if (input.kind === 'total') {
    return isPossibleTurnTotal(input.points) ? ok(input.points) : err('INVALID_TURN');
  }
  if (input.darts.length !== 3) return err('INVALID_TURN');
  try {
    const scores = input.darts.map(dartPoints);
    if (!scores.every((value) => Number.isInteger(value))) return err('INVALID_DART');
    return ok(scores.reduce((sum, score) => sum + score, 0));
  } catch {
    return err('INVALID_DART');
  }
}
