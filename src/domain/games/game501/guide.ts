import { dartPoints } from '../dart';
import type { Dart } from '../dart';

type Target = Exclude<Dart, { kind: 'miss' }>;
interface Plan {
  readonly darts: readonly Target[];
  readonly leave: number;
  readonly cost: number;
}

const targets: Target[] = [
  { kind: 'bull', multiplier: 1 },
  { kind: 'bull', multiplier: 2 },
];
for (let sector = 20; sector >= 1; sector--) {
  for (const multiplier of [3, 1, 2] as const) {
    targets.push({ kind: 'number', sector, multiplier });
  }
}

// Relative preferences, not measured hit probabilities.
function difficulty(target: Target, final: boolean): number {
  if (target.kind === 'bull') return target.multiplier === 2 ? 12 : 6;
  if (final) {
    if (target.sector === 16) return 0;
    if (target.sector === 20) return 1;
    return target.sector % 2 === 0 ? 2 : 3;
  }
  if (target.multiplier === 1) return 0;
  return target.multiplier === 3 ? 5 : 9;
}

// Work backwards from a double. Each layer adds one dart in hand.
function extend(previous: ReadonlyMap<number, Plan>, checkout: boolean): Map<number, Plan> {
  const plans = new Map<number, Plan>();
  for (const target of targets) {
    const points = dartPoints(target);
    for (const [rest, tail] of previous) {
      if (rest === 0 && target.multiplier !== 2) continue;
      const score = points + rest;
      const single = target.kind === 'bull' ? 25 : target.sector;
      const losesFinish = single !== points && !previous.has(score - single);
      const cost = tail.cost + difficulty(target, rest === 0) + (losesFinish ? 4 : 0);
      const best = plans.get(score);
      if (best) {
        const extraDarts = checkout ? tail.darts.length + 1 - best.darts.length : 0;
        if (extraDarts > 0 || (extraDarts === 0 && best.cost <= cost)) continue;
      }
      plans.set(score, { darts: [target, ...tail.darts], leave: tail.leave, cost });
    }
  }
  return plans;
}

function buildGuide(): ReadonlyMap<number, Plan>[] {
  const finishes = [new Map<number, Plan>()];
  for (let count = 1; count <= 3; count++) {
    const previous = new Map(finishes[count - 1]);
    previous.set(0, { darts: [], leave: 0, cost: 0 });
    finishes.push(extend(previous, true));
  }

  // If the leg needs another visit, prefer a short, easy next checkout.
  let setups = new Map<number, Plan>();
  for (const [score, finish] of finishes[3] ?? []) {
    setups.set(score, { darts: [], leave: score, cost: finish.cost + finish.darts.length * 20 });
  }
  for (let count = 1; count <= 3; count++) {
    setups = extend(setups, false);
    for (const [score, plan] of setups) {
      if (!finishes[count]?.has(score)) finishes[count]?.set(score, plan);
    }
  }
  return finishes;
}

const guide = buildGuide();

export function suggest501(remaining: number, dartsLeft: number) {
  if (
    !Number.isInteger(remaining) ||
    remaining < 2 ||
    remaining > 501 ||
    !Number.isInteger(dartsLeft) ||
    dartsLeft < 1 ||
    dartsLeft > 3
  )
    return null;
  const plan = guide[dartsLeft]?.get(remaining);
  const darts: readonly Target[] =
    plan?.darts ??
    Array.from({ length: dartsLeft }, (): Target => ({
      kind: 'number',
      sector: 20,
      multiplier: 3,
    }));
  return {
    remaining,
    darts,
    leave: plan?.leave ?? remaining - dartsLeft * 60,
    goal: !plan ? 'score' : plan.leave === 0 ? 'finish' : 'setup',
  } as const;
}
