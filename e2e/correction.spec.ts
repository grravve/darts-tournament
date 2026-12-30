import { expect, test } from '@playwright/test';
import { applyCommand } from '../src/application/app-command';
import type { AppCommand } from '../src/application/app-command';
import { emptyState } from '../src/application/persistence/app-state';
import { encodeState } from '../src/infrastructure/persistence/state-envelope';

const time = '2026-12-29T12:00:00.000Z';
const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;

test('confirms dependent resets before changing a finished bracket result', async ({ page }) => {
  let state = emptyState();
  function apply(command: AppCommand): void {
    const updated = applyCommand(state, command);
    if (!updated.success || updated.value.kind !== 'save')
      throw new Error('Invalid tournament setup');
    state = updated.value.state;
  }
  const players = ['Анна', 'Борис', 'Вера', 'Глеб'];
  for (const [index, name] of players.entries()) {
    apply({ type: 'player.add', id: id(index + 1), name, time });
  }
  const tournamentId = id(5);
  const fixtures = [10, 11, 12, 13].map(id);
  apply({
    type: 'tournament.add',
    id: tournamentId,
    name: 'Финальный кубок',
    config: {
      division: 'singles',
      format: { kind: 'single-elimination', thirdPlace: true },
      game: { mode: '21', penaltyLimit: 3 },
      legsToWin: 1,
    },
    entries: players.map((_, index) => ({
      kind: 'player',
      id: id(index + 6),
      playerId: id(index + 1),
    })),
  });
  apply({ type: 'tournament.start', id: tournamentId, fixtureIds: fixtures });
  for (const [index, fixtureId] of fixtures.entries()) {
    apply({
      type: 'match',
      id: tournamentId,
      fixtureId,
      action: { kind: 'open', opening: 'B', legId: id(index + 14) },
    });
    for (const points of [0, 21, 0, 21, 0]) {
      apply({ type: 'match', id: tournamentId, fixtureId, action: { kind: 'total', points } });
    }
  }
  await page.addInitScript(
    (data) => localStorage.setItem('darts.app-state', data),
    encodeState(state, time),
  );
  await page.goto(`/#/tournaments/${tournamentId}`);
  await expect(page.locator('.champion .player')).toHaveText('Анна');
  await page.getByRole('link', { name: 'Матч Анна — Борис' }).click();
  const undo = page.getByRole('button', { name: 'Отменить последний подход' });
  await undo.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Раунд 2 · Анна / Вера')).toBeVisible();
  await expect(dialog.getByText('Раунд 2 · Борис / Глеб')).toBeVisible();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByText('Победитель · Анна')).toBeVisible();
  await undo.click();
  await dialog.getByRole('button', { name: 'Подтвердить сброс' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Ход игрока Борис')).toBeVisible();
  await page.getByRole('link', { name: 'К турниру' }).click();
  await expect(page.locator('.champion .player')).toHaveText('—');
  await expect(page.getByText('Ожидает участников', { exact: true })).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Матч Вера — Глеб' })).toBeVisible();
});
