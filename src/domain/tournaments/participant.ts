import type { MatchParticipant } from '../matches/match';
import type { Player } from '../players/player';
import { err, ok } from '../shared/result';
import type { Result } from '../shared/result';
import type { Team } from '../teams/team';

export type Division = 'singles' | 'doubles';

export type ParticipantEntry =
  | { readonly id: string; readonly kind: 'player'; readonly playerId: string }
  | {
      readonly id: string;
      readonly kind: 'team';
      readonly teamId: string;
      readonly playerIds: readonly [string, string];
    };

export interface TournamentParticipant extends MatchParticipant {
  readonly tournamentId: string;
  readonly source:
    | { readonly kind: 'player'; readonly playerId: string }
    | { readonly kind: 'team'; readonly teamId: string };
  readonly nameSnapshot: string;
  readonly lineupSnapshot: readonly { readonly id: string; readonly name: string }[];
}

export interface Directory {
  readonly players: readonly Player[];
  readonly teams: readonly Team[];
}

export type RegistrationError =
  | 'INVALID_DIVISION'
  | 'DUPLICATE_PARTICIPANT'
  | 'DUPLICATE_PLAYER'
  | 'INVALID_PAIR'
  | 'PLAYER_UNAVAILABLE'
  | 'TEAM_UNAVAILABLE';

export function resolveParticipants(
  tournamentId: string,
  division: Division,
  entries: readonly ParticipantEntry[],
  directory: Directory,
): Result<readonly TournamentParticipant[], RegistrationError> {
  const players = new Map(directory.players.map((player) => [player.id, player]));
  const teams = new Map(directory.teams.map((team) => [team.id, team]));
  const participants: TournamentParticipant[] = [];
  const participantIds = new Set<string>();
  const sourceIds = new Set<string>();
  const selectedPlayers = new Set<string>();

  for (const entry of entries) {
    if ((division === 'singles') !== (entry.kind === 'player')) return err('INVALID_DIVISION');
    const sourceId = entry.kind === 'player' ? entry.playerId : entry.teamId;
    if (participantIds.has(entry.id) || sourceIds.has(sourceId)) {
      return err('DUPLICATE_PARTICIPANT');
    }

    const team = entry.kind === 'team' ? teams.get(entry.teamId) : undefined;
    const sourceEntity = entry.kind === 'player' ? players.get(entry.playerId) : team;
    if (!sourceEntity || sourceEntity.archivedAt !== undefined) {
      return err(entry.kind === 'player' ? 'PLAYER_UNAVAILABLE' : 'TEAM_UNAVAILABLE');
    }
    const playerIds: MatchParticipant['playerIds'] =
      entry.kind === 'player' ? [entry.playerId] : [...entry.playerIds];
    if (
      team &&
      (playerIds.length !== 2 ||
        playerIds[0] === playerIds[1] ||
        playerIds.some((id) => !team.playerIds.includes(id)))
    ) {
      return err('INVALID_PAIR');
    }

    const lineupSnapshot: { id: string; name: string }[] = [];
    for (const id of playerIds) {
      if (selectedPlayers.has(id)) return err('DUPLICATE_PLAYER');
      const player = players.get(id);
      if (!player || player.archivedAt !== undefined) return err('PLAYER_UNAVAILABLE');
      selectedPlayers.add(id);
      lineupSnapshot.push({ id, name: player.name });
    }

    const source: TournamentParticipant['source'] =
      entry.kind === 'player'
        ? { kind: 'player', playerId: entry.playerId }
        : { kind: 'team', teamId: entry.teamId };
    participants.push({
      id: entry.id,
      tournamentId,
      source,
      nameSnapshot: sourceEntity.name,
      lineupSnapshot,
      playerIds,
    });
    participantIds.add(entry.id);
    sourceIds.add(sourceId);
  }
  return ok(participants);
}
