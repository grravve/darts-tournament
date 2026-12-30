import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { draftEggLimit } from '../../../domain/games/game21/eggs';
import type { FixtureView } from '../../../domain/tournaments/fixture';
import type { ParticipantEntry } from '../../../domain/tournaments/participant';
import { samePair } from '../../../domain/tournaments/round-robin/standings';
import { initialFixtureCount } from '../../../domain/tournaments/tournament';
import { projectTournament } from '../../../domain/tournaments/tournament-engine';
import { FIXTURE_STATUSES, FORMATS, LIFECYCLES, MODES } from '../../shared/labels';
import { AppStore } from '../../state/app-store';
import { TournamentBracket } from './tournament-bracket';

@Component({
  selector: 'app-tournament-page',
  imports: [RouterLink, TournamentBracket],
  templateUrl: './tournament-page.html',
})
export class TournamentPage {
  readonly id = input.required<string>();
  protected readonly store = inject(AppStore);
  protected readonly formRandom = signal(false);
  protected readonly status = LIFECYCLES;
  protected readonly fixtureStatus = FIXTURE_STATUSES;
  protected readonly formats = FORMATS;
  protected readonly modes = MODES;
  protected readonly draftEggLimit = draftEggLimit;
  protected readonly tournament = computed(() =>
    this.store.snapshot().tournaments.find(({ id }) => id === this.id()),
  );
  protected readonly view = computed(() => {
    const tournament = this.tournament();
    if (!tournament || tournament.lifecycle === 'draft') return null;
    const view = projectTournament(tournament);
    return view.success ? view.value : null;
  });
  protected readonly names = computed(() => {
    const tournament = this.tournament();
    return new Map(
      tournament && tournament.lifecycle !== 'draft'
        ? tournament.participants.map(({ id, nameSnapshot }) => [id, nameSnapshot] as const)
        : [],
    );
  });
  protected readonly rounds = computed(() => {
    const groups = new Map<number, FixtureView[]>();
    for (const view of this.view()?.fixtures ?? []) {
      const { round } = view.fixture;
      const group = groups.get(round) ?? [];
      group.push(view);
      groups.set(round, group);
    }
    return [...groups].map(([round, matches]) => ({ round, matches }));
  });
  protected readonly pendingPairs = computed(() => {
    const view = this.view();
    if (view?.kind !== 'round-robin') return [];
    return view.standings.requiredTieBreaks.filter(
      (pair) =>
        !view.fixtures.some(
          ({ fixture, participantIds: { A, B } }) =>
            fixture.stage === 'tie-break' && A !== null && B !== null && samePair(A, B, pair),
        ),
    );
  });

  protected draftName(entry: ParticipantEntry): string {
    const { players, teams } = this.store.snapshot();
    if (entry.kind === 'player')
      return players.find(({ id }) => id === entry.playerId)?.name ?? 'Игрок';
    const name = teams.find(({ id }) => id === entry.teamId)?.name ?? 'Команда';
    const lineup = entry.playerIds.map((id) => players.find((player) => player.id === id)?.name);
    return `${name} · ${lineup.join(' / ')}`;
  }

  protected name(id: string | null): string {
    return id === null ? '—' : (this.names().get(id) ?? 'Участник');
  }

  protected start(): void {
    const draft = this.tournament();
    if (draft?.lifecycle !== 'draft') return;
    const order = draft.entries.map(({ id }) => id);
    if (this.formRandom()) shuffle(order);
    const fixtureIds = Array.from({ length: initialFixtureCount(draft.config, order.length) }, () =>
      crypto.randomUUID(),
    );
    void this.store.dispatch({ type: 'tournament.start', id: draft.id, order, fixtureIds });
  }

  protected lifecycle(
    type: 'tournament.finish' | 'tournament.archive' | 'tournament.restore',
  ): void {
    void this.store.dispatch({ type, id: this.id() });
  }

  protected schedule(pair: readonly [string, string]): void {
    void this.store.dispatch({
      type: 'tournament.tieBreak',
      id: this.id(),
      fixtureId: crypto.randomUUID(),
      pair,
    });
  }
}

function shuffle(order: string[]): void {
  for (let index = order.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    const current = order[index];
    const next = order[target];
    if (current !== undefined && next !== undefined) {
      order[index] = next;
      order[target] = current;
    }
  }
}
