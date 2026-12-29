import type { FixtureView } from '../fixture';

interface Statistics {
  matchesPlayed: number;
  wins: number;
  losses: number;
  legsFor: number;
  legsAgainst: number;
  legDifference: number;
}

export interface Standing extends Readonly<Statistics> {
  readonly participantId: string;
  readonly place: number;
}

export interface RoundRobinStandings {
  readonly rows: readonly Standing[];
  readonly regularComplete: boolean;
  readonly requiredTieBreaks: readonly (readonly [string, string])[];
  readonly unresolvedTies: readonly (readonly string[])[];
}

type CompletedFixture = Extract<FixtureView, { status: 'completed' }>;

export function projectStandings(
  participantIds: readonly string[],
  fixtures: readonly FixtureView[],
): RoundRobinStandings {
  const statistics = new Map<string, Statistics>();
  for (const id of participantIds) {
    statistics.set(id, {
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      legsFor: 0,
      legsAgainst: 0,
      legDifference: 0,
    });
  }
  const regular = fixtures.filter((view) => view.fixture.stage === 'round-robin');
  const results = regular.filter((view): view is CompletedFixture => view.status === 'completed');
  for (const result of results) {
    for (const side of ['A', 'B'] as const) {
      const entry = statistics.get(result.participantIds[side]);
      if (!entry) continue;
      const won = result.participantIds[side] === result.winnerId;
      entry.matchesPlayed += 1;
      entry.wins += Number(won);
      entry.losses += Number(!won);
      entry.legsFor += result.legsWon[side];
      entry.legsAgainst += result.legsWon[side === 'A' ? 'B' : 'A'];
      entry.legDifference = entry.legsFor - entry.legsAgainst;
    }
  }

  const regularComplete = regular.length > 0 && regular.length === results.length;
  const rows: Standing[] = [];
  const requiredTieBreaks: [string, string][] = [];
  const unresolvedTies: string[][] = [];
  const sorted = [...statistics].map(([participantId, stats]) => ({ participantId, ...stats }));
  for (const group of groupByRank(sorted, compareStatistics)) {
    const wins = headToHeadWins(group.map((row) => row.participantId), results);
    const compareHeadToHead = (first: (typeof group)[number], second: (typeof group)[number]) =>
      (wins.get(second.participantId) ?? 0) - (wins.get(first.participantId) ?? 0);
    for (const tied of groupByRank(group, compareHeadToHead)) {
      const [first, second] = tied;
      if (regularComplete && tied.length === 2 && first && second) {
        const pair: [string, string] = [first.participantId, second.participantId];
        requiredTieBreaks.push(pair);
        const tieBreak = fixtures.find(
          (view): view is CompletedFixture =>
            view.status === 'completed' &&
            view.fixture.stage === 'tie-break' &&
            samePair(view.participantIds.A, view.participantIds.B, pair),
        );
        if (tieBreak) {
          const ordered =
            tieBreak.winnerId === first.participantId ? [first, second] : [second, first];
          for (const row of ordered) rows.push({ ...row, place: rows.length + 1 });
          continue;
        }
      }
      if (regularComplete && tied.length > 1) {
        unresolvedTies.push(tied.map((row) => row.participantId));
      }
      const place = rows.length + 1;
      for (const row of tied) rows.push({ ...row, place });
    }
  }
  return { rows, regularComplete, requiredTieBreaks, unresolvedTies };
}

export function samePair(first: string, second: string, pair: readonly [string, string]): boolean {
  return (pair[0] === first && pair[1] === second) || (pair[0] === second && pair[1] === first);
}

function compareStatistics(first: Statistics, second: Statistics): number {
  return (
    second.wins - first.wins ||
    second.legDifference - first.legDifference ||
    second.legsFor - first.legsFor
  );
}

function groupByRank<T>(rows: readonly T[], compare: (first: T, second: T) => number): T[][] {
  const groups: T[][] = [];
  let previous: T | undefined;
  for (const row of [...rows].sort(compare)) {
    const group = groups.at(-1);
    if (group && previous !== undefined && compare(previous, row) === 0) group.push(row);
    else groups.push([row]);
    previous = row;
  }
  return groups;
}

function headToHeadWins(
  participantIds: readonly string[],
  results: readonly CompletedFixture[],
): ReadonlyMap<string, number> {
  const group = new Set(participantIds);
  const wins = new Map<string, number>();
  for (const { winnerId, loserId } of results) {
    if (group.has(winnerId) && group.has(loserId)) {
      wins.set(winnerId, (wins.get(winnerId) ?? 0) + 1);
    }
  }
  return wins;
}
