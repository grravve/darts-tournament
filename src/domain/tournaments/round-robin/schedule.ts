import type { FixturePlan } from '../fixture';

export function planRoundRobin(participantIds: readonly string[]): readonly FixturePlan[] {
  const rotation: (string | null)[] = [...participantIds];
  if (rotation.length < 2) return [];
  if (rotation.length % 2 !== 0) rotation.push(null);

  const fixtures: FixturePlan[] = [];
  for (let round = 1; round < rotation.length; round += 1) {
    for (let index = 0; index < rotation.length / 2; index += 1) {
      const first = rotation[index];
      const second = rotation[rotation.length - 1 - index];
      if (first == null || second == null) continue;

      const [A, B] = index === 0 && round % 2 === 0 ? [second, first] : [first, second];
      fixtures.push({
        round,
        stage: 'round-robin',
        sources: {
          A: { kind: 'participant', participantId: A },
          B: { kind: 'participant', participantId: B },
        },
      });
    }
    const last = rotation.pop();
    if (last !== undefined) rotation.splice(1, 0, last);
  }
  return fixtures;
}
