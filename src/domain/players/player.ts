import { err, ok } from '../shared/result';
import type { Result } from '../shared/result';

export interface Player {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly archivedAt?: string;
}

export function createPlayer(
  id: string,
  name: string,
  createdAt: string,
): Result<Player, 'EMPTY_NAME'> {
  const normalized = name.trim();
  return normalized ? ok({ id, name: normalized, createdAt }) : err('EMPTY_NAME');
}

export function renamePlayer(
  player: Player,
  name: string,
): Result<Player, 'EMPTY_NAME' | 'PLAYER_ARCHIVED'> {
  if (player.archivedAt !== undefined) return err('PLAYER_ARCHIVED');
  const normalized = name.trim();
  return normalized ? ok({ ...player, name: normalized }) : err('EMPTY_NAME');
}

export function archivePlayer(player: Player, archivedAt: string): Player {
  return player.archivedAt === undefined ? { ...player, archivedAt } : player;
}
