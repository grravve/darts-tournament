import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { FixtureView } from '../../../domain/tournaments/fixture';
import { FIXTURE_STATUSES } from '../../shared/labels';

@Component({
  selector: 'app-tournament-bracket',
  imports: [RouterLink],
  templateUrl: './tournament-bracket.html',
  styleUrl: './tournament-bracket.scss',
})
export class TournamentBracket {
  readonly fixtures = input.required<readonly FixtureView[]>();
  readonly names = input.required<ReadonlyMap<string, string>>();
  readonly tournamentId = input.required<string>();
  protected readonly sides = ['A', 'B'] as const;
  protected readonly statuses = FIXTURE_STATUSES;

  protected readonly rounds = computed(() => {
    const groups = new Map<number, FixtureView[]>();
    for (const match of this.fixtures()) {
      const { round, stage } = match.fixture;
      if (stage === 'third-place') continue;
      const group = groups.get(round) ?? [];
      group.push(match);
      groups.set(round, group);
    }
    return [...groups.values()];
  });

  protected readonly thirdPlace = computed(() =>
    this.fixtures().find(({ fixture }) => fixture.stage === 'third-place'),
  );

  protected readonly champion = computed(() => {
    const final = this.fixtures().find(({ fixture }) => fixture.stage === 'final');
    return final?.status === 'completed' ? this.name(final.winnerId) : null;
  });

  protected name(id: string | null): string {
    return id === null ? '—' : (this.names().get(id) ?? 'Участник');
  }
}
