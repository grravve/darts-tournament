import type { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'tournaments' },
  {
    path: 'tournaments',
    loadComponent: () =>
      import('./features/dashboard/dashboard').then((module) => module.Dashboard),
  },
  {
    path: 'tournaments/new',
    loadComponent: () =>
      import('./features/tournaments/tournament-editor').then((module) => module.TournamentEditor),
  },
  {
    path: 'tournaments/:id/edit',
    loadComponent: () =>
      import('./features/tournaments/tournament-editor').then((module) => module.TournamentEditor),
  },
  {
    path: 'tournaments/:id/matches/:fixtureId',
    loadComponent: () => import('./features/matches/match-page').then((module) => module.MatchPage),
  },
  {
    path: 'tournaments/:id',
    loadComponent: () =>
      import('./features/tournaments/tournament-page').then((module) => module.TournamentPage),
  },
  {
    path: 'directory',
    loadComponent: () =>
      import('./features/directory/directory').then((module) => module.DirectoryPage),
  },
  {
    path: 'history',
    data: { history: true },
    loadComponent: () =>
      import('./features/dashboard/dashboard').then((module) => module.Dashboard),
  },
  {
    path: 'settings',
    loadComponent: () => import('./features/settings/settings').then((module) => module.Settings),
  },
  { path: '**', redirectTo: 'tournaments' },
];
