import { describe, expect, it } from 'vitest';
import { planRoundRobin } from './schedule';

describe('Round-robin schedule', () => {
  it.each([
    { count: 2, rounds: 1, matches: 1 },
    { count: 5, rounds: 5, matches: 10 },
    { count: 6, rounds: 5, matches: 15 },
  ])('pairs $count participants once each in $rounds rounds', ({ count, rounds, matches }) => {
    const participants = Array.from({ length: count }, (_, index) => String(index));
    const fixtures = planRoundRobin(participants);
    expect(fixtures).toEqual(planRoundRobin(participants));
    expect(fixtures).toHaveLength(matches);
    const pairs = new Set<string>();
    const appearances = new Map<number, Set<string>>();

    for (const { round, sources } of fixtures) {
      if (sources.A.kind !== 'participant' || sources.B.kind !== 'participant') {
        throw new Error('Round-robin match must have two participants');
      }
      const { participantId: A } = sources.A;
      const { participantId: B } = sources.B;
      const seen = appearances.get(round) ?? new Set<string>();
      expect(A).not.toBe(B);
      expect(seen.has(A)).toBe(false);
      expect(seen.has(B)).toBe(false);
      seen.add(A);
      seen.add(B);
      pairs.add([A, B].sort().join(','));
      appearances.set(round, seen);
    }

    expect(pairs.size).toBe(matches);
    expect(appearances.size).toBe(rounds);
    for (const seen of appearances.values()) expect(seen.size).toBe(count - (count % 2));
  });
});
