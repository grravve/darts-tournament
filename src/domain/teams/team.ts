import type { Player } from '../players/player';
import { err, ok } from '../shared/result';
import type { Result } from '../shared/result';

export interface Team {
  readonly id: string;
  readonly name: string;
  readonly playerIds: readonly string[];
  readonly createdAt: string;
  readonly archivedAt?: string;
}

type TeamError = 'EMPTY_NAME' | 'DUPLICATE_PLAYER' | 'PLAYER_NOT_FOUND' | 'TEAM_ARCHIVED';

export function createTeam(
  id: string,
  name: string,
  playerIds: readonly string[],
  createdAt: string,
  players: readonly Player[],
): Result<Team, TeamError> {
  return editTeam({ id, name, createdAt, playerIds: [] }, name, playerIds, players);
}

export function editTeam(
  team: Team,
  name: string,
  playerIds: readonly string[],
  players: readonly Player[],
): Result<Team, TeamError> {
  if (team.archivedAt !== undefined) return err('TEAM_ARCHIVED');
  const normalized = name.trim();
  if (!normalized) return err('EMPTY_NAME');
  if (new Set(playerIds).size !== playerIds.length) return err('DUPLICATE_PLAYER');
  const directory = new Set(players.map((player) => player.id));
  if (playerIds.some((id) => !directory.has(id))) return err('PLAYER_NOT_FOUND');
  return ok({ ...team, name: normalized, playerIds: [...playerIds] });
}

export function archiveTeam(team: Team, archivedAt: string): Team {
  return team.archivedAt === undefined ? { ...team, archivedAt } : team;
}
