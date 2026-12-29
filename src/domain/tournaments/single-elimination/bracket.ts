import { err, ok } from '../../shared/result';
import type { Result } from '../../shared/result';
import type { Fixture, SlotSource } from '../fixture';

export function bracketSize(participantCount: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(2, participantCount)));
}

export function planBracket(
  participantIds: readonly string[],
  fixtureIds: readonly string[],
  thirdPlace: boolean,
): Result<readonly Fixture[], 'INVALID_FIXTURE_IDS' | 'INVALID_ENTRIES'> {
  if (participantIds.length < 2) return err('INVALID_ENTRIES');
  const size = bracketSize(participantIds.length);
  const byeCount = size - participantIds.length;
  const firstRoundMatches = size / 2;
  const includeThirdPlace = thirdPlace && participantIds.length >= 4;
  if (fixtureIds.length !== size - 1 + Number(includeThirdPlace)) return err('INVALID_FIXTURE_IDS');

  const byePositions = new Set(
    Array.from({ length: byeCount }, (_, index) =>
      Math.floor((index * firstRoundMatches) / byeCount),
    ),
  );
  const fixtures: Fixture[] = [];
  let seedIndex = 0;
  for (let index = 0; index < firstRoundMatches; index += 1) {
    const id = fixtureIds[fixtures.length];
    const first = participantIds[seedIndex++];
    if (id === undefined) return err('INVALID_FIXTURE_IDS');
    if (first === undefined) return err('INVALID_ENTRIES');
    let B: SlotSource = { kind: 'bye' };
    if (!byePositions.has(index)) {
      const second = participantIds[seedIndex++];
      if (second === undefined) return err('INVALID_ENTRIES');
      B = { kind: 'participant', participantId: second };
    }
    fixtures.push({
      id,
      round: 1,
      stage: size === 2 ? 'final' : 'bracket',
      sources: { A: { kind: 'participant', participantId: first }, B },
    });
  }

  let previous = fixtures.slice();
  for (let round = 2; previous.length > 1; round += 1) {
    const current: Fixture[] = [];
    for (let index = 0; index < previous.length; index += 2) {
      const first = previous[index];
      const second = previous[index + 1];
      const id = fixtureIds[fixtures.length];
      if (!first || !second || id === undefined) return err('INVALID_FIXTURE_IDS');
      const final = previous.length === 2;
      const fixture: Fixture = {
        id,
        round,
        stage: final ? 'final' : 'bracket',
        sources: {
          A: { kind: 'winner-of', fixtureId: first.id },
          B: { kind: 'winner-of', fixtureId: second.id },
        },
      };
      fixtures.push(fixture);
      current.push(fixture);
      if (final && includeThirdPlace) {
        const thirdPlaceId = fixtureIds[fixtures.length];
        if (thirdPlaceId === undefined) return err('INVALID_FIXTURE_IDS');
        fixtures.push({
          id: thirdPlaceId,
          round,
          stage: 'third-place',
          sources: {
            A: { kind: 'loser-of', fixtureId: first.id },
            B: { kind: 'loser-of', fixtureId: second.id },
          },
        });
      }
    }
    previous = current;
  }
  return ok(fixtures);
}
