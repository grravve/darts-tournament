import { draftEggLimit, MARKS_PER_EGG } from '../domain/games/game21/eggs';
import type { MatchError } from '../domain/matches/match';
import { archivePlayer, createPlayer, renamePlayer } from '../domain/players/player';
import { err, ok } from '../domain/shared/result';
import type { Result } from '../domain/shared/result';
import { archiveTeam, createTeam, editTeam } from '../domain/teams/team';
import type { ParticipantEntry } from '../domain/tournaments/participant';
import {
  archiveTournament,
  createTournament,
  editTournamentDraft,
  restoreTournament,
  startTournament,
} from '../domain/tournaments/tournament';
import type { TournamentConfig, TournamentError } from '../domain/tournaments/tournament';
import { completeTournament, scheduleTieBreak } from '../domain/tournaments/tournament-engine';
import { applyMatchAction } from './match-action';
import type { MatchAction } from './match-action';
import type { AppState } from './persistence/app-state';
import type { Density } from './persistence/ui-preferences';

type CatalogCommand =
  | {
      readonly type: 'player.add';
      readonly id: string;
      readonly name: string;
      readonly time: string;
    }
  | { readonly type: 'player.rename'; readonly id: string; readonly name: string }
  | { readonly type: 'player.archive' | 'team.archive'; readonly id: string; readonly time: string }
  | {
      readonly type: 'team.add' | 'team.edit';
      readonly id: string;
      readonly name: string;
      readonly playerIds: readonly string[];
      readonly time: string;
    };

type TournamentCommand =
  | {
      readonly type: 'tournament.add' | 'tournament.edit';
      readonly id: string;
      readonly name: string;
      readonly config: TournamentConfig;
      readonly entries: readonly ParticipantEntry[];
    }
  | {
      readonly type: 'tournament.start';
      readonly id: string;
      readonly fixtureIds: readonly string[];
      readonly order?: readonly string[];
    }
  | {
      readonly type: 'tournament.finish' | 'tournament.archive' | 'tournament.restore';
      readonly id: string;
    }
  | {
      readonly type: 'tournament.tieBreak';
      readonly id: string;
      readonly fixtureId: string;
      readonly pair: readonly [string, string];
    };

export interface MatchCommand {
  readonly type: 'match';
  readonly id: string;
  readonly fixtureId: string;
  readonly action: MatchAction;
  readonly confirmedResetIds?: readonly string[];
}

export type AppCommand =
  | CatalogCommand
  | TournamentCommand
  | MatchCommand
  | { readonly type: 'settings.density'; readonly density: Density };

export type CommandError =
  | TournamentError
  | MatchError
  | 'PLAYER_NOT_FOUND'
  | 'PLAYER_ARCHIVED'
  | 'TEAM_NOT_FOUND'
  | 'TEAM_ARCHIVED'
  | 'TOURNAMENT_NOT_FOUND'
  | 'DUPLICATE_ID';

export type CommandOutcome =
  | { readonly kind: 'save'; readonly state: AppState }
  | { readonly kind: 'confirmationRequired'; readonly resetFixtureIds: readonly string[] };

export function applyCommand(
  state: AppState,
  command: AppCommand,
): Result<CommandOutcome, CommandError> {
  const saved = (next: AppState): Result<CommandOutcome, CommandError> =>
    ok({ kind: 'save', state: next });

  switch (command.type) {
    case 'settings.density':
      return saved({ ...state, settings: { ...state.settings, density: command.density } });
    case 'player.add': {
      if (state.players.some(({ id }) => id === command.id)) return err('DUPLICATE_ID');
      const created = createPlayer(command.id, command.name, command.time);
      return created.success
        ? saved({ ...state, players: [...state.players, created.value] })
        : created;
    }
    case 'player.rename':
    case 'player.archive': {
      const player = state.players.find(({ id }) => id === command.id);
      if (!player) return err('PLAYER_NOT_FOUND');
      const updated =
        command.type === 'player.rename'
          ? renamePlayer(player, command.name)
          : ok(archivePlayer(player, command.time));
      return updated.success
        ? saved({ ...state, players: replace(state.players, updated.value) })
        : updated;
    }
    case 'team.add': {
      if (state.teams.some(({ id }) => id === command.id)) return err('DUPLICATE_ID');
      const created = createTeam(
        command.id,
        command.name,
        command.playerIds,
        command.time,
        state.players,
      );
      return created.success
        ? saved({ ...state, teams: [...state.teams, created.value] })
        : created;
    }
    case 'team.edit':
    case 'team.archive': {
      const team = state.teams.find(({ id }) => id === command.id);
      if (!team) return err('TEAM_NOT_FOUND');
      const updated =
        command.type === 'team.edit'
          ? editTeam(team, command.name, command.playerIds, state.players)
          : ok(archiveTeam(team, command.time));
      return updated.success
        ? saved({ ...state, teams: replace(state.teams, updated.value) })
        : updated;
    }
    case 'tournament.add': {
      if (state.tournaments.some(({ id }) => id === command.id)) return err('DUPLICATE_ID');
      const draft = createTournament(command.id, command.name, command.config);
      if (!draft.success) return draft;
      const updated = editTournamentDraft(
        draft.value,
        command.name,
        command.config,
        command.entries,
        state,
      );
      return updated.success
        ? saved({ ...state, tournaments: [...state.tournaments, updated.value] })
        : updated;
    }
    default: {
      const tournament = state.tournaments.find(({ id }) => id === command.id);
      if (!tournament) return err('TOURNAMENT_NOT_FOUND');
      if (command.type === 'match') {
        const outcome = applyMatchAction(tournament, command);
        if (!outcome.success) return outcome;
        if (outcome.value.kind === 'confirmationRequired') return ok(outcome.value);
        return saved({
          ...state,
          tournaments: replace(state.tournaments, outcome.value.tournament),
        });
      }

      const updated = (() => {
        switch (command.type) {
          case 'tournament.edit':
            return editTournamentDraft(
              tournament,
              command.name,
              command.config,
              command.entries,
              state,
            );
          case 'tournament.start': {
            const { game } = tournament.config;
            if (tournament.lifecycle === 'draft' && game.mode === '21') {
              const penaltyLimit = draftEggLimit(game.penaltyLimit) * MARKS_PER_EGG;
              const config = { ...tournament.config, game: { ...game, penaltyLimit } };
              return startTournament(
                { ...tournament, config },
                state,
                command.fixtureIds,
                command.order,
              );
            }
            return startTournament(tournament, state, command.fixtureIds, command.order);
          }
          case 'tournament.finish':
            return completeTournament(tournament);
          case 'tournament.archive':
            return archiveTournament(tournament);
          case 'tournament.restore':
            return restoreTournament(tournament);
          case 'tournament.tieBreak':
            return scheduleTieBreak(tournament, command.fixtureId, command.pair);
        }
      })();
      return updated.success
        ? saved({ ...state, tournaments: replace(state.tournaments, updated.value) })
        : updated;
    }
  }
}

function replace<T extends { readonly id: string }>(items: readonly T[], updated: T): readonly T[] {
  return items.map((item) => (item.id === updated.id ? updated : item));
}
