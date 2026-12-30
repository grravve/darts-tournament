import type { Player } from '../../domain/players/player';
import type { Team } from '../../domain/teams/team';
import type { Tournament } from '../../domain/tournaments/tournament';
import type { Density } from './ui-preferences';

export interface AppState {
  readonly players: readonly Player[];
  readonly teams: readonly Team[];
  readonly tournaments: readonly Tournament[];
  readonly statistics: Readonly<Record<string, unknown>>;
  readonly settings: { readonly density: Density };
}

export function emptyState(density: Density = 'touch'): AppState {
  return { players: [], teams: [], tournaments: [], statistics: {}, settings: { density } };
}
