import { Component, computed, inject, input, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { GameConfig } from '../../../domain/games/game-config';
import type { Division, ParticipantEntry } from '../../../domain/tournaments/participant';
import type { TournamentConfig } from '../../../domain/tournaments/tournament';
import { DEFAULT_EGG_LIMIT, draftEggLimit, MARKS_PER_EGG } from '../../../domain/games/game21/eggs';
import { AppStore } from '../../state/app-store';

@Component({
  selector: 'app-tournament-editor',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './tournament-editor.html',
})
export class TournamentEditor implements OnInit {
  readonly id = input<string>();
  protected readonly store = inject(AppStore);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    name: ['', Validators.required],
    division: this.formBuilder.control<Division>('singles'),
    mode: this.formBuilder.control<GameConfig['mode']>('21'),
    format: this.formBuilder.control<TournamentConfig['format']['kind']>('round-robin'),
    legsToWin: [1, [Validators.required, Validators.min(1)]],
    eggs: this.formBuilder.control<number | null>(DEFAULT_EGG_LIMIT),
    thirdPlace: [false],
  });
  protected get invalidEggs(): boolean {
    const eggs = this.form.controls.eggs.value;
    if (this.form.controls.mode.value !== '21') return false;
    if (eggs === null) return true;
    return !Number.isSafeInteger(eggs) || eggs < 1 || !Number.isSafeInteger(eggs * MARKS_PER_EGG);
  }
  protected readonly entries = signal<readonly ParticipantEntry[]>([]);
  protected readonly current = computed(() =>
    this.store.snapshot().tournaments.find(({ id }) => id === this.id()),
  );
  protected readonly players = computed(() =>
    this.store.snapshot().players.filter((player) => !player.archivedAt),
  );
  protected readonly teams = computed(() =>
    this.store
      .snapshot()
      .teams.filter((team) => !team.archivedAt)
      .map((team) => ({
        ...team,
        options: this.players().filter(({ id }) => team.playerIds.includes(id)),
      })),
  );

  ngOnInit(): void {
    const tournament = this.current();
    if (tournament?.lifecycle !== 'draft') return;
    const { division, format, game, legsToWin } = tournament.config;
    this.form.setValue({
      name: tournament.name,
      division,
      format: format.kind,
      mode: game.mode,
      legsToWin,
      eggs: game.mode === '21' ? draftEggLimit(game.penaltyLimit) : DEFAULT_EGG_LIMIT,
      thirdPlace: format.kind === 'single-elimination' && format.thirdPlace,
    });
    this.entries.set(tournament.entries);
  }

  protected clearSelections(): void {
    this.entries.set([]);
  }

  protected playerSelected(id: string): boolean {
    return this.entries().some((entry) => entry.kind === 'player' && entry.playerId === id);
  }

  protected selectPlayer(id: string, checked: boolean): void {
    if (checked)
      this.entries.update((entries) => [
        ...entries,
        { id: crypto.randomUUID(), kind: 'player', playerId: id },
      ]);
    else
      this.entries.update((entries) =>
        entries.filter((entry) => entry.kind !== 'player' || entry.playerId !== id),
      );
  }

  protected teamEntry(id: string): Extract<ParticipantEntry, { kind: 'team' }> | undefined {
    return this.entries().find(
      (entry): entry is Extract<ParticipantEntry, { kind: 'team' }> =>
        entry.kind === 'team' && entry.teamId === id,
    );
  }

  protected selectTeam(teamId: string, checked: boolean): void {
    const [first, second] = this.teams().find(({ id }) => id === teamId)?.options ?? [];
    if (checked && first && second) {
      this.entries.update((entries) => [
        ...entries,
        { id: crypto.randomUUID(), kind: 'team', teamId, playerIds: [first.id, second.id] },
      ]);
    } else {
      this.entries.update((entries) =>
        entries.filter((entry) => entry.kind !== 'team' || entry.teamId !== teamId),
      );
    }
  }

  protected changePair(teamId: string, index: 0 | 1, playerId: string): void {
    this.entries.update((entries) =>
      entries.map((entry) => {
        if (entry.kind !== 'team' || entry.teamId !== teamId) return entry;
        const current = entry.playerIds;
        const playerIds: [string, string] = [current[0], current[1]];
        playerIds[index] = playerId;
        if (current[1 - index] === playerId) playerIds[1 - index] = current[index];
        return { ...entry, playerIds };
      }),
    );
  }

  protected entryName(entry: ParticipantEntry): string {
    const { players, teams } = this.store.snapshot();
    return (
      (entry.kind === 'player'
        ? players.find(({ id }) => id === entry.playerId)?.name
        : teams.find(({ id }) => id === entry.teamId)?.name) ?? 'Участник'
    );
  }

  protected move(index: number, offset: -1 | 1): void {
    this.entries.update((entries) => {
      const updated = [...entries];
      const other = index + offset;
      const first = updated[index];
      const second = updated[other];
      if (!first || !second) return entries;
      updated[index] = second;
      updated[other] = first;
      return updated;
    });
  }

  protected remove(id: string): void {
    this.entries.update((entries) => entries.filter((entry) => entry.id !== id));
  }

  protected async save(): Promise<void> {
    if (this.invalidEggs) return;
    const { name, division, format, mode, legsToWin, eggs, thirdPlace } = this.form.getRawValue();
    const game: GameConfig =
      mode === '21' ? { mode, penaltyLimit: Number(eggs) * MARKS_PER_EGG } : { mode };
    const existing = this.current();
    const id = existing?.id ?? crypto.randomUUID();
    const result = await this.store.dispatch({
      type: existing ? 'tournament.edit' : 'tournament.add',
      id,
      name,
      entries: this.entries(),
      config: {
        division,
        legsToWin: Number(legsToWin),
        format: format === 'round-robin' ? { kind: format } : { kind: format, thirdPlace },
        game,
      },
    });
    if (result.kind === 'saved') await this.router.navigate(['/tournaments', id]);
  }
}
