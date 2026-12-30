import { Component, computed, inject, signal } from '@angular/core';
import type { Player } from '../../../domain/players/player';
import type { Team } from '../../../domain/teams/team';
import { AppStore } from '../../state/app-store';

@Component({
  selector: 'app-directory',
  templateUrl: './directory.html',
})
export class DirectoryPage {
  protected readonly store = inject(AppStore);
  protected readonly playerId = signal<string | null>(null);
  protected readonly playerName = signal('');
  protected readonly teamId = signal<string | null>(null);
  protected readonly teamName = signal('');
  protected readonly roster = signal<readonly string[]>([]);
  protected readonly players = computed(() => this.store.snapshot().players);
  protected readonly teams = computed(() => this.store.snapshot().teams);
  protected readonly query = signal('');
  protected readonly visiblePlayers = computed(() =>
    this.players().filter(({ name }) => name.toLowerCase().includes(this.query())),
  );
  protected readonly visibleTeams = computed(() =>
    this.teams().filter(({ name }) => name.toLowerCase().includes(this.query())),
  );
  protected readonly selectablePlayers = computed(() =>
    this.players().filter(({ id, archivedAt }) => !archivedAt || this.roster().includes(id)),
  );
  protected readonly names = computed(
    () => new Map(this.players().map(({ id, name }) => [id, name])),
  );

  protected editPlayer(player?: Player): void {
    this.playerId.set(player?.id ?? null);
    this.playerName.set(player?.name ?? '');
  }

  protected async savePlayer(): Promise<void> {
    const id = this.playerId();
    const name = this.playerName();
    const result = await this.store.dispatch(
      id
        ? { type: 'player.rename', id, name }
        : { type: 'player.add', id: crypto.randomUUID(), time: new Date().toISOString(), name },
    );
    if (result.kind === 'saved') this.editPlayer();
  }

  protected async archivePlayer(id: string): Promise<void> {
    const result = await this.store.dispatch({
      type: 'player.archive',
      id,
      time: new Date().toISOString(),
    });
    if (result.kind === 'saved' && id === this.playerId()) this.editPlayer();
  }

  protected editTeam(team?: Team): void {
    this.teamId.set(team?.id ?? null);
    this.teamName.set(team?.name ?? '');
    this.roster.set(team?.playerIds ?? []);
  }

  protected toggleRoster(id: string, checked: boolean): void {
    this.roster.update((ids) => (checked ? [...ids, id] : ids.filter((entry) => entry !== id)));
  }

  protected async saveTeam(): Promise<void> {
    const id = this.teamId();
    const result = await this.store.dispatch({
      type: id ? 'team.edit' : 'team.add',
      id: id ?? crypto.randomUUID(),
      name: this.teamName(),
      playerIds: this.roster(),
      time: new Date().toISOString(),
    });
    if (result.kind === 'saved') this.editTeam();
  }

  protected async archiveTeam(id: string): Promise<void> {
    const result = await this.store.dispatch({
      type: 'team.archive',
      id,
      time: new Date().toISOString(),
    });
    if (result.kind === 'saved' && id === this.teamId()) this.editTeam();
  }

  protected rosterLabel(team: Team): string {
    return team.playerIds.map((id) => this.names().get(id) ?? id).join(', ');
  }
}
