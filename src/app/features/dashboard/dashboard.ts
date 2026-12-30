import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { projectTournament } from '../../../domain/tournaments/tournament-engine';
import { FORMATS, LIFECYCLES, MODES } from '../../shared/labels';
import { AppStore } from '../../state/app-store';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  readonly history = input(false);
  protected readonly store = inject(AppStore);
  protected readonly formats = FORMATS;
  protected readonly states = LIFECYCLES;
  protected readonly modes = MODES;
  protected readonly tournaments = computed(() =>
    this.store
      .snapshot()
      .tournaments.filter((tournament) =>
        this.history()
          ? tournament.lifecycle === 'archived' || tournament.lifecycle === 'completed'
          : tournament.lifecycle === 'draft' || tournament.lifecycle === 'active',
      )
      .slice()
      .reverse()
      .map((tournament) => {
        if (tournament.lifecycle === 'draft') {
          return { tournament, participantCount: tournament.entries.length };
        }
        const projection = projectTournament(tournament);
        const matches = projection.success
          ? projection.value.fixtures.filter(({ status }) => status !== 'bye')
          : [];
        const resume =
          tournament.lifecycle === 'active' && projection.success
            ? projection.value.fixtures.find(
                ({ status }) => status === 'inProgress' || status === 'betweenLegs',
              )
            : undefined;
        return {
          tournament,
          participantCount: tournament.participants.length,
          resume: resume?.fixture.id,
          progress: matches.length
            ? {
                finished: matches.filter(({ status }) => status === 'completed').length,
                total: matches.length,
              }
            : null,
        };
      }),
  );
}
