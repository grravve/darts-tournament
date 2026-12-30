import { z } from 'zod';
import type { AppState } from '../../application/persistence/app-state';
import { DENSITIES } from '../../application/persistence/ui-preferences';
import { validAppState } from '../../application/persistence/validate-state';
import { err, ok } from '../../domain/shared/result';
import type { Result } from '../../domain/shared/result';
import { MAX_BACKUP_BYTES, SCHEMA_VERSION } from './state-envelope';

const id = z.uuid();
const date = z.iso.datetime();
const name = z
  .string()
  .min(1)
  .refine((value) => value === value.trim());
const positiveInt = z.number().int().positive();
const side = z.enum(['A', 'B']);
const pair = z.tuple([id, id]);
const playerIds = z.union([z.tuple([id]), pair]);
const participantSource = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('player'), playerId: id }),
  z.strictObject({ kind: z.literal('team'), teamId: id }),
]);
const entry = z.discriminatedUnion('kind', [
  participantSource.options[0].extend({ id }),
  participantSource.options[1].extend({ id, playerIds: pair }),
]);
const participant = z.strictObject({
  id,
  tournamentId: id,
  source: participantSource,
  playerIds,
  nameSnapshot: name,
  lineupSnapshot: z.array(z.strictObject({ id, name })),
});

const dart = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('miss') }),
  z.strictObject({ kind: z.literal('bull'), multiplier: z.union([z.literal(1), z.literal(2)]) }),
  z.strictObject({
    kind: z.literal('number'),
    sector: z.number().int().min(1).max(20),
    multiplier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  }),
]);
const turn = z.strictObject({
  side,
  playerId: id,
  input: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('total'), points: z.number().int().min(0).max(180) }),
    z.strictObject({ kind: z.literal('darts'), darts: z.array(dart).min(1).max(3) }),
  ]),
});
const matchParticipant = z.strictObject({ id, playerIds });
const play = z.strictObject({
  fixtureId: id,
  participants: z.strictObject({ A: matchParticipant, B: matchParticipant }),
  legs: z
    .array(
      z.strictObject({
        id,
        openingSide: side,
        openingPlayerIndexBySide: z.strictObject({
          A: z.number().int().min(0).max(1),
          B: z.number().int().min(0).max(1),
        }),
        turns: z.array(turn),
      }),
    )
    .min(1),
  draft: z.array(dart).max(3).optional(),
});
const slot = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('participant'), participantId: id }),
  z.strictObject({ kind: z.literal('winner-of'), fixtureId: id }),
  z.strictObject({ kind: z.literal('loser-of'), fixtureId: id }),
  z.strictObject({ kind: z.literal('bye') }),
]);
const fixture = z.strictObject({
  id,
  round: positiveInt,
  stage: z.enum(['round-robin', 'tie-break', 'bracket', 'final', 'third-place']),
  sources: z.strictObject({ A: slot, B: slot }),
  play: play.optional(),
});
const config = z.strictObject({
  division: z.enum(['singles', 'doubles']),
  format: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('round-robin') }),
    z.strictObject({ kind: z.literal('single-elimination'), thirdPlace: z.boolean() }),
  ]),
  legsToWin: positiveInt,
  game: z.discriminatedUnion('mode', [
    z.strictObject({ mode: z.literal('21'), penaltyLimit: positiveInt }),
    z.strictObject({ mode: z.literal('501') }),
    z.strictObject({ mode: z.literal('cricket') }),
  ]),
});
const tournament = z.discriminatedUnion('lifecycle', [
  z.strictObject({ id, name, config, lifecycle: z.literal('draft'), entries: z.array(entry) }),
  z.strictObject({
    id,
    name,
    config,
    lifecycle: z.enum(['active', 'completed', 'archived']),
    participants: z.array(participant),
    fixtures: z.array(fixture),
  }),
]);
const player = z.strictObject({ id, name, createdAt: date, archivedAt: date.optional() });
const stateV1 = z.strictObject({
  players: z.array(player),
  teams: z.array(player.extend({ playerIds: z.array(id) })),
  tournaments: z.array(tournament),
  settings: z.strictObject({ density: z.enum(DENSITIES) }),
});
const version = z.object({ schemaVersion: z.number().int() });
const envelopeV1 = z.strictObject({
  schemaVersion: z.literal(1),
  updatedAt: date,
  data: stateV1,
});
const envelope = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  updatedAt: date,
  data: stateV1.extend({ statistics: z.record(z.string(), z.json()) }),
});

export type StateReadError =
  'INVALID_JSON' | 'UNSUPPORTED_VERSION' | 'INVALID_DATA' | 'FILE_TOO_LARGE' | 'MIGRATION_FAILED';

export function decodeState(contents: string): Result<AppState, StateReadError> {
  const result = readEnvelope(contents);
  return result.success ? ok(result.value.data) : result;
}

export function readEnvelope(contents: string): Result<
  {
    data: AppState;
    migrated: boolean;
  },
  StateReadError
> {
  if (
    contents.length > MAX_BACKUP_BYTES ||
    new TextEncoder().encode(contents).length > MAX_BACKUP_BYTES
  ) {
    return err('FILE_TOO_LARGE');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch {
    return err('INVALID_JSON');
  }
  const header = version.safeParse(parsed);
  if (!header.success) return err('INVALID_DATA');
  const migrated = header.data.schemaVersion !== SCHEMA_VERSION;
  if (header.data.schemaVersion === 1) {
    const legacy = envelopeV1.safeParse(parsed);
    if (!legacy.success) return err('MIGRATION_FAILED');
    parsed = {
      ...legacy.data,
      schemaVersion: 2,
      data: { ...legacy.data.data, statistics: {} },
    };
  } else if (migrated) return err('UNSUPPORTED_VERSION');
  const result = envelope.safeParse(parsed);
  if (!result.success || !validAppState(result.data.data)) {
    return err(migrated ? 'MIGRATION_FAILED' : 'INVALID_DATA');
  }
  return ok({ data: result.data.data, migrated });
}
