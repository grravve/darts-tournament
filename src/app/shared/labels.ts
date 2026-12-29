import type { Dart } from '../../domain/games/dart';
import type { GameConfig } from '../../domain/games/game-config';
import type { FixtureView } from '../../domain/tournaments/fixture';
import type { Tournament, TournamentConfig } from '../../domain/tournaments/tournament';

export const MODES: Readonly<Record<GameConfig['mode'], string>> = {
  '21': '21',
  '501': '501',
  cricket: 'Крикет',
};

export const FORMATS: Readonly<Record<TournamentConfig['format']['kind'], string>> = {
  'round-robin': 'Круговой',
  'single-elimination': 'Олимпийский',
};

export const LIFECYCLES: Readonly<Record<Tournament['lifecycle'], string>> = {
  draft: 'Черновик',
  active: 'Идёт',
  completed: 'Завершён',
  archived: 'В архиве',
};

export const FIXTURE_STATUSES: Readonly<Record<FixtureView['status'], string>> = {
  awaitingParticipants: 'Ожидает участников',
  ready: 'Готов к старту',
  inProgress: 'Идёт матч',
  betweenLegs: 'Перерыв между легами',
  completed: 'Завершён',
  bye: 'Проход без игры',
};

export function dartLabel(dart: Dart): string {
  switch (dart.kind) {
    case 'miss':
      return 'Промах';
    case 'bull':
      return dart.multiplier === 1 ? '25' : 'Bull';
    case 'number':
      return `${['', 'S', 'D', 'T'][dart.multiplier]}${dart.sector}`;
  }
}
