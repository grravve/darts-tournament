import { describe, expect, it } from 'vitest';
import { dartPoints } from '../dart';
import { previewGame501Turn } from './game501-rules';
import { suggest501 } from './guide';

describe('501 guide', () => {
  it('plans from the last double and keeps a finish after a single when possible', () => {
    expect(suggest501(170, 3)?.darts.map(dartPoints)).toEqual([60, 60, 50]);
    expect(suggest501(100, 2)?.darts.map(dartPoints)).toEqual([60, 40]);
    expect(suggest501(41, 2)?.darts.map(dartPoints)).toEqual([9, 32]);
    expect(suggest501(41, 1)?.leave).toBe(32);
    expect(suggest501(182, 1)?.darts.map(dartPoints)).toEqual([54]);
    expect(suggest501(501, 3)?.leave).toBe(321);
    expect(suggest501(40, 0)).toBeNull();
    expect(suggest501(1, 3)).toBeNull();
  });

  it('knows every three-dart bogey', () => {
    const bogeys = Array.from({ length: 169 }, (_, i) => i + 2).filter(
      (score) => suggest501(score, 3)?.goal !== 'finish',
    );
    expect(bogeys).toEqual([159, 162, 163, 165, 166, 168, 169]);
  });

  it('checks out whenever reachable, otherwise sets up the next visit or maximizes points', () => {
    const hits = [25, 50];
    for (let n = 1; n <= 20; n++) hits.push(n, 2 * n, 3 * n);
    let reachable = new Set([50, ...Array.from({ length: 20 }, (_, i) => 2 * (i + 1))]);
    for (let count = 1; count <= 6; count++) {
      for (let score = 2; score <= 501; score++) {
        const plan = suggest501(score, count <= 3 ? count : count - 3);
        if (!plan) throw new Error('Missing plan');
        if (count > 3) {
          expect(plan.goal !== 'score').toBe(reachable.has(score));
          continue;
        }
        expect(plan.goal === 'finish').toBe(reachable.has(score));
        expect(plan.darts.length).toBeLessThanOrEqual(count);
        if (plan.goal !== 'finish') expect(plan.darts.length).toBe(count);
        const preview = previewGame501Turn(
          { mode: '501', remaining: { A: score, B: 501 }, winner: null },
          'A',
          plan.darts,
        );
        expect(preview).toMatchObject({
          success: true,
          value: {
            outcome: {
              resolution: plan.goal === 'finish' ? 'win' : 'normal',
              state: { remaining: { A: plan.leave } },
            },
          },
        });
        if (plan.goal === 'setup') expect(suggest501(plan.leave, 3)?.goal).toBe('finish');
        if (plan.goal === 'score') expect(plan.leave).toBe(score - 60 * count);
      }
      reachable = new Set(
        [...reachable].flatMap((rest) => [rest, ...hits.map((points) => points + rest)]),
      );
    }
  });
});
