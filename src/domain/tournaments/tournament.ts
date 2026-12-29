import { validMatchSettings } from '../matches/match';
import type { MatchSettings } from '../matches/match';
import { err, ok } from '../shared/result';
import type { Result } from '../shared/result';
import type { Fixture } from './fixture';
import { resolveParticipants } from './participant';
import type {
  Directory,
  Division,
  ParticipantEntry,
  RegistrationError,
  TournamentParticipant,
} from './participant';
import { planRoundRobin } from './round-robin/schedule';
import { bracketSize, planBracket } from './single-elimination/bracket';

export interface TournamentConfig extends MatchSettings {
  readonly division: Division;
  readonly format:
    | { readonly kind: 'round-robin' }
    | { readonly kind: 'single-elimination'; readonly thirdPlace: boolean };
}

interface TournamentDetails {
  readonly id: string;
  readonly name: string;
  readonly config: TournamentConfig;
}

export interface DraftTournament extends TournamentDetails {
  readonly lifecycle: 'draft';
  readonly entries: readonly ParticipantEntry[];
}

export interface StartedTournament extends TournamentDetails {
  readonly lifecycle: 'active' | 'completed' | 'archived';
  readonly participants: readonly TournamentParticipant[];
  readonly fixtures: readonly Fixture[];
}

export type Tournament = DraftTournament | StartedTournament;

export type TournamentError =
  | RegistrationError
  | 'EMPTY_NAME'
  | 'INVALID_MATCH_SETTINGS'
  | 'TOURNAMENT_LOCKED'
  | 'INVALID_LIFECYCLE'
  | 'NOT_ENOUGH_PARTICIPANTS'
  | 'INVALID_DRAW_ORDER'
  | 'INVALID_FIXTURE_IDS'
  | 'INVALID_ENTRIES'
  | 'FIXTURE_NOT_FOUND'
  | 'FIXTURE_NOT_READY'
  | 'INVALID_FIXTURE'
  | 'INVALID_MATCH_HISTORY'
  | 'TOURNAMENT_INCOMPLETE'
  | 'TIE_BREAK_NOT_REQUIRED';

export function createTournament(
  id: string,
  name: string,
  config: TournamentConfig,
): Result<DraftTournament, TournamentError> {
  const normalized = name.trim();
  if (!normalized) return err('EMPTY_NAME');
  if (!validMatchSettings(config)) return err('INVALID_MATCH_SETTINGS');
  return ok({ id, name: normalized, config, lifecycle: 'draft', entries: [] });
}

export function editTournamentDraft(
  tournament: Tournament,
  name: string,
  config: TournamentConfig,
  entries: readonly ParticipantEntry[],
  directory: Directory,
): Result<DraftTournament, TournamentError> {
  if (tournament.lifecycle !== 'draft') return err('TOURNAMENT_LOCKED');
  const draft = createTournament(tournament.id, name, config);
  if (!draft.success) return draft;
  const participants = resolveParticipants(tournament.id, config.division, entries, directory);
  if (!participants.success) return participants;
  return ok({ ...draft.value, entries: entries.map(copyEntry) });
}

export function initialFixtureCount(config: TournamentConfig, participantCount: number): number {
  if (participantCount < 2) return 0;
  return config.format.kind === 'round-robin'
    ? (participantCount * (participantCount - 1)) / 2
    : bracketSize(participantCount) - 1 + Number(config.format.thirdPlace && participantCount >= 4);
}

export function startTournament(
  tournament: Tournament,
  directory: Directory,
  fixtureIds: readonly string[],
  drawOrder?: readonly string[],
): Result<StartedTournament, TournamentError> {
  if (tournament.lifecycle !== 'draft') return err('TOURNAMENT_LOCKED');
  if (!tournament.name.trim()) return err('EMPTY_NAME');
  if (!validMatchSettings(tournament.config)) return err('INVALID_MATCH_SETTINGS');
  if (tournament.entries.length < 2) return err('NOT_ENOUGH_PARTICIPANTS');

  const registered = resolveParticipants(
    tournament.id,
    tournament.config.division,
    tournament.entries,
    directory,
  );
  if (!registered.success) return registered;
  const byId = new Map(registered.value.map((participant) => [participant.id, participant]));
  const order = drawOrder ?? registered.value.map((participant) => participant.id);
  if (order.length !== byId.size || new Set(order).size !== byId.size) {
    return err('INVALID_DRAW_ORDER');
  }

  const participants: TournamentParticipant[] = [];
  for (const id of order) {
    const participant = byId.get(id);
    if (!participant) return err('INVALID_DRAW_ORDER');
    participants.push(participant);
  }
  if (
    fixtureIds.length !== initialFixtureCount(tournament.config, participants.length) ||
    new Set(fixtureIds).size !== fixtureIds.length ||
    fixtureIds.some((id) => !id)
  ) {
    return err('INVALID_FIXTURE_IDS');
  }

  const format = tournament.config.format;
  const fixtures: Fixture[] = [];
  if (format.kind === 'round-robin') {
    for (const [index, plan] of planRoundRobin(order).entries()) {
      const id = fixtureIds[index];
      if (id === undefined) return err('INVALID_FIXTURE_IDS');
      fixtures.push({ ...plan, id });
    }
  } else {
    const bracket = planBracket(order, fixtureIds, format.thirdPlace);
    if (!bracket.success) return bracket;
    fixtures.push(...bracket.value);
  }

  return ok({
    id: tournament.id,
    name: tournament.name,
    config: {
      ...tournament.config,
      game: { ...tournament.config.game },
      format: { ...format },
    },
    lifecycle: 'active',
    participants,
    fixtures,
  });
}

export function archiveTournament(
  tournament: Tournament,
): Result<StartedTournament, TournamentError> {
  if (tournament.lifecycle !== 'completed') return err('INVALID_LIFECYCLE');
  return ok({ ...tournament, lifecycle: 'archived' });
}

export function restoreTournament(
  tournament: Tournament,
): Result<StartedTournament, TournamentError> {
  if (tournament.lifecycle !== 'archived') return err('INVALID_LIFECYCLE');
  return ok({ ...tournament, lifecycle: 'completed' });
}

function copyEntry(entry: ParticipantEntry): ParticipantEntry {
  return entry.kind === 'player' ? { ...entry } : { ...entry, playerIds: [...entry.playerIds] };
}
