import { replayMatch } from '../matches/match-engine';
import type { MatchParticipant, MatchSettings } from '../matches/match';
import { err, ok } from '../shared/result';
import type { Result } from '../shared/result';
import { oppositeSide } from '../shared/side';
import type { Fixture, FixtureView, SlotSource } from './fixture';

const BYE = Symbol('bye');
type Slot = string | typeof BYE | null;
type ProjectionError = 'INVALID_FIXTURE' | 'INVALID_MATCH_HISTORY';

interface FixtureProjection {
  readonly views: readonly FixtureView[];
  readonly resetFixtureIds: readonly string[];
}

export function projectFixtures(
  fixtures: readonly Fixture[],
  participants: readonly MatchParticipant[],
  settings: MatchSettings,
  correctionOf?: string,
): Result<FixtureProjection, ProjectionError> {
  const roster = new Map(participants.map((participant) => [participant.id, participant]));
  const seen = new Map<string, FixtureView>();
  const resetFixtureIds: string[] = [];

  function resolve(source: SlotSource): Slot | undefined {
    if (source.kind === 'bye') return BYE;
    if (source.kind === 'participant') {
      return roster.has(source.participantId) ? source.participantId : undefined;
    }
    const previous = seen.get(source.fixtureId);
    if (!previous) return undefined;
    if (previous.status === 'completed') {
      return source.kind === 'winner-of' ? previous.winnerId : previous.loserId;
    }
    if (previous.status === 'bye') {
      return source.kind === 'winner-of' ? previous.winnerId : undefined;
    }
    return null;
  }

  for (const original of fixtures) {
    const A = resolve(original.sources.A);
    const B = resolve(original.sources.B);
    if (A === undefined || B === undefined || (A !== null && A === B) || seen.has(original.id)) {
      return err('INVALID_FIXTURE');
    }
    let fixture = original;
    if (
      fixture.play &&
      (!matchesParticipant(fixture.play.participants.A, A, roster) ||
        !matchesParticipant(fixture.play.participants.B, B, roster))
    ) {
      if (correctionOf === undefined || correctionOf === fixture.id) {
        return err('INVALID_MATCH_HISTORY');
      }
      fixture = { ...fixture, play: undefined };
      resetFixtureIds.push(fixture.id);
    }
    const view = projectFixture(fixture, A, B, settings);
    if (!view.success) return view;
    seen.set(fixture.id, view.value);
  }

  return ok({ views: [...seen.values()], resetFixtureIds });
}

function matchesParticipant(
  played: MatchParticipant,
  slot: Slot,
  roster: ReadonlyMap<string, MatchParticipant>,
): boolean {
  if (typeof slot !== 'string' || played.id !== slot) return false;
  const expected = roster.get(slot);
  return (
    expected !== undefined &&
    expected.playerIds.length === played.playerIds.length &&
    expected.playerIds.every((id, index) => id === played.playerIds[index])
  );
}

function projectFixture(
  fixture: Fixture,
  A: Slot,
  B: Slot,
  settings: MatchSettings,
): Result<FixtureView, ProjectionError> {
  if (A === null || B === null) {
    const participantIds = { A: A === BYE ? null : A, B: B === BYE ? null : B };
    return ok({ fixture, participantIds, status: 'awaitingParticipants' });
  }
  if (A === BYE && typeof B === 'string') {
    return ok({ fixture, participantIds: { A: null, B }, status: 'bye', winnerId: B });
  }
  if (B === BYE && typeof A === 'string') {
    return ok({ fixture, participantIds: { A, B: null }, status: 'bye', winnerId: A });
  }
  if (typeof A !== 'string' || typeof B !== 'string') return err('INVALID_FIXTURE');

  const participantIds = { A, B };
  if (!fixture.play) return ok({ fixture, participantIds, status: 'ready' });
  if (fixture.play.fixtureId !== fixture.id) return err('INVALID_MATCH_HISTORY');
  const match = replayMatch(fixture.play, settings);
  if (!match.success) return err('INVALID_MATCH_HISTORY');
  if (match.value.status !== 'completed') {
    return ok({ fixture, participantIds, status: match.value.status });
  }
  const { winner, legsWon } = match.value;
  return ok({
    fixture,
    participantIds,
    status: 'completed',
    winnerId: participantIds[winner],
    loserId: participantIds[oppositeSide(winner)],
    legsWon,
  });
}
