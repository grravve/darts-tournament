import { describe, expect, it } from 'vitest';
import type { FixtureView } from '../fixture';
import { projectStandings } from './standings';

function completed(A: string, B: string, legsA: number, legsB: number): FixtureView {
  const [winnerId, loserId] = legsA > legsB ? [A, B] : [B, A];
  return {
    status: 'completed',
    fixture: {
      id: A + B,
      round: 1,
      stage: 'round-robin',
      sources: {
        A: { kind: 'participant', participantId: A },
        B: { kind: 'participant', participantId: B },
      },
    },
    participantIds: { A, B },
    winnerId,
    loserId,
    legsWon: { A: legsA, B: legsB },
  };
}

describe('Round-robin ranking', () => {
  it('uses leg difference first and legs won next among players with the same match wins', () => {
    const matches = [
      completed('a', 'b', 3, 2),
      completed('a', 'c', 1, 3),
      completed('a', 'd', 3, 0),
      completed('b', 'c', 3, 0),
      completed('b', 'd', 3, 0),
      completed('c', 'd', 3, 0),
    ];
    const standings = projectStandings(['a', 'b', 'c', 'd'], matches);
    expect(standings.rows).toMatchObject([
      { participantId: 'b', place: 1, wins: 2, legDifference: 5, legsFor: 8 },
      { participantId: 'a', place: 2, wins: 2, legDifference: 2, legsFor: 7 },
      { participantId: 'c', place: 3, wins: 2, legDifference: 2, legsFor: 6 },
      { participantId: 'd', place: 4, wins: 0 },
    ]);
  });
});
