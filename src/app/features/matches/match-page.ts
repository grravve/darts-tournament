import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MatchCommand } from '../../../application/app-command';
import type { MatchAction } from '../../../application/match-action';
import { dartPoints } from '../../../domain/games/dart';
import { previewTurn } from '../../../domain/games/game-engine';
import { suggest501 } from '../../../domain/games/game501/guide';
import { replayMatch } from '../../../domain/matches/match-engine';
import type { Side } from '../../../domain/shared/side';
import { projectTournament } from '../../../domain/tournaments/tournament-engine';
import { eggCount, penaltyMarks } from '../../shared/eggs';
import { dartLabel, FIXTURE_STATUSES, MODES } from '../../shared/labels';
import { AppStore } from '../../state/app-store';

@Component({
  selector: 'app-match-page',
  imports: [RouterLink],
  templateUrl: './match-page.html',
  styleUrl: './match-page.scss',
})
export class MatchPage {
  readonly id = input.required<string>();
  readonly fixtureId = input.required<string>();
  protected readonly store = inject(AppStore);
  protected readonly sectors = Array.from({ length: 20 }, (_, index) => index + 1);
  protected readonly targets = [20, 19, 18, 17, 16, 15, 'bull'] as const;
  protected readonly sides = ['A', 'B'] as const;
  protected readonly modes = MODES;
  protected readonly fixtureStatus = FIXTURE_STATUSES;
  protected readonly dartLabel = dartLabel;
  protected readonly eggCount = eggCount;
  protected readonly factors = [2, 3] as const;
  protected readonly multiplier = signal<1 | 2 | 3>(1);
  protected readonly bust = signal(false);
  protected readonly total = signal('');
  protected readonly pending = signal<{
    readonly command: MatchCommand;
    readonly fixtureIds: readonly string[];
  } | null>(null);

  protected readonly tournament = computed(() => {
    const tournament = this.store.snapshot().tournaments.find(({ id }) => id === this.id());
    return tournament && tournament.lifecycle !== 'draft' ? tournament : null;
  });
  protected readonly field = computed(() => {
    const tournament = this.tournament();
    if (!tournament) return null;
    const view = projectTournament(tournament);
    return view.success ? view.value.fixtures : null;
  });
  protected readonly position = computed(() =>
    this.field()?.find(({ fixture }) => fixture.id === this.fixtureId()),
  );
  protected readonly play = computed(() => this.position()?.fixture.play);
  protected readonly match = computed(() => {
    const play = this.play();
    const tournament = this.tournament();
    if (!play || !tournament) return null;
    const match = replayMatch(play, tournament.config);
    return match.success ? match.value : null;
  });
  protected readonly penaltyMarks = computed(() => {
    const game = this.match()?.game;
    return game?.mode === '21'
      ? { A: penaltyMarks(game.penalties.A), B: penaltyMarks(game.penalties.B) }
      : { A: [], B: [] };
  });
  protected readonly editable = computed(
    () => this.tournament()?.lifecycle !== 'archived' && this.store.canEdit(),
  );
  protected readonly throwingSide = computed(() => {
    const match = this.match();
    return match?.status === 'inProgress' ? match.side : null;
  });
  protected readonly draft = computed(() => this.play()?.draft ?? []);
  protected readonly draftPoints = computed(() =>
    this.draft().reduce((sum, dart) => sum + dartPoints(dart), 0),
  );
  protected readonly hint = computed(() => {
    const match = this.match();
    if (
      match?.status !== 'inProgress' ||
      match.draft.status !== 'incomplete' ||
      this.tournament()?.lifecycle === 'archived'
    )
      return null;
    const game = match.draft.outcome.state;
    return game.mode === '501'
      ? suggest501(game.remaining[match.side], 3 - this.draft().length)
      : null;
  });
  protected readonly hasHistory = computed(
    () => this.play()?.legs.some(({ turns }) => turns.length > 0) ?? false,
  );

  protected name(id: string | null): string {
    return (
      this.tournament()?.participants.find((participant) => participant.id === id)?.nameSnapshot ??
      '—'
    );
  }

  protected playerName(id: string): string {
    const members = this.tournament()?.participants.flatMap(({ lineupSnapshot }) => lineupSnapshot);
    return members?.find((player) => player.id === id)?.name ?? 'Игрок';
  }

  protected fixtureName(id: string): string {
    const view = this.field()?.find(({ fixture }) => fixture.id === id);
    return view
      ? `Раунд ${view.fixture.round} · ${this.name(view.participantIds.A)} / ${this.name(view.participantIds.B)}`
      : id;
  }

  protected open(opening: Side, dialog: HTMLDialogElement): void {
    void this.act({ kind: 'open', opening, legId: crypto.randomUUID() }, dialog);
  }

  protected nextLeg(dialog: HTMLDialogElement): void {
    void this.act({ kind: 'nextLeg', legId: crypto.randomUUID() }, dialog);
  }

  protected async act(action: MatchAction, dialog: HTMLDialogElement): Promise<void> {
    const command: MatchCommand = {
      type: 'match',
      id: this.id(),
      fixtureId: this.fixtureId(),
      action,
    };
    const current = this.match();
    const preview =
      action.kind === 'dart' && current?.status === 'inProgress'
        ? previewTurn(current.game, current.side, [...this.draft(), action.dart])
        : null;
    const result = await this.store.dispatch(command);
    if (result.kind === 'confirmationRequired') {
      this.pending.set({ command, fixtureIds: result.resetFixtureIds });
      if (!dialog.open) dialog.showModal();
    } else if (result.kind === 'saved') {
      this.bust.set(!!preview?.success && preview.value.outcome.resolution === 'bust');
      if (action.kind === 'dart' || action.kind === 'total') this.multiplier.set(1);
      if (action.kind === 'total') this.total.set('');
    }
  }

  protected submitTotal(dialog: HTMLDialogElement): void {
    if (this.total().trim() === '') return;
    void this.act({ kind: 'total', points: Number(this.total()) }, dialog);
  }

  protected async confirmCorrection(dialog: HTMLDialogElement): Promise<void> {
    const pending = this.pending();
    if (!pending) return;
    const result = await this.store.dispatch({
      ...pending.command,
      confirmedResetIds: pending.fixtureIds,
    });
    if (result.kind === 'saved') dialog.close();
    if (result.kind === 'confirmationRequired') {
      this.pending.set({ command: pending.command, fixtureIds: result.resetFixtureIds });
    }
  }
}
