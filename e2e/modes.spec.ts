import { expect, test } from '@playwright/test';
import type { Dart } from '../src/domain/games/dart';
import type { GameConfig } from '../src/domain/games/game-config';
import type { TurnRecord } from '../src/domain/matches/match';
import type { AppState } from '../src/application/persistence/app-state';
import { encodeState } from '../src/infrastructure/persistence/state-envelope';

const date = '2026-12-29T12:00:00.000Z';
const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;

function preparedMatch(game: GameConfig, turns: readonly TurnRecord[]) {
  const players = [
    { id: id(1), name: 'Анна', createdAt: date },
    { id: id(2), name: 'Борис', createdAt: date },
  ];
  const participants = players.map(({ id: playerId, name }, index) => ({
    id: id(4 + index),
    tournamentId: id(3),
    source: { kind: 'player' as const, playerId },
    playerIds: [playerId] as const,
    nameSnapshot: name,
    lineupSnapshot: [{ id: playerId, name }],
  }));
  const data: AppState = {
    players,
    teams: [],
    settings: { density: 'touch' },
    tournaments: [
      {
        id: id(3),
        name: 'Кубок',
        lifecycle: 'active',
        config: { division: 'singles', format: { kind: 'round-robin' }, game, legsToWin: 1 },
        participants,
        fixtures: [
          {
            id: id(6),
            round: 1,
            stage: 'round-robin',
            sources: {
              A: { kind: 'participant', participantId: id(4) },
              B: { kind: 'participant', participantId: id(5) },
            },
            play: {
              fixtureId: id(6),
              participants: {
                A: { id: id(4), playerIds: [id(1)] },
                B: { id: id(5), playerIds: [id(2)] },
              },
              legs: [
                { id: id(7), openingSide: 'A', openingPlayerIndexBySide: { A: 0, B: 0 }, turns },
              ],
            },
          },
        ],
      },
    ],
  };
  return encodeState(data, date);
}

const route = `/#/tournaments/${id(3)}/matches/${id(6)}`;

test('501 requires a double for checkout and reports a bust before confirmation', async ({
  page,
}) => {
  const turns = [180, 0, 180, 0, 101, 0].map((points, index): TurnRecord => ({
    side: index % 2 === 0 ? 'A' : 'B',
    playerId: id(index % 2 === 0 ? 1 : 2),
    input: { kind: 'total', points },
  }));
  await page.addInitScript(
    (data) => localStorage.setItem('darts.app-state', data),
    preparedMatch({ mode: '501' }, turns),
  );
  await page.goto(route);
  await expect(page.getByText('40 : 501')).toBeVisible();
  await page.getByRole('button', { name: 'Тройной', exact: true }).click();
  await page.getByRole('button', { name: 'Сектор 20', exact: true }).click();
  await expect(page.getByText('Перебор.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Отменить бросок' }).click();
  await page.getByRole('button', { name: 'Двойной', exact: true }).click();
  await page.getByRole('button', { name: 'Сектор 20', exact: true }).click();
  await page.getByRole('button', { name: 'Подтвердить подход' }).click();
  await expect(page.getByText('Победитель · Анна')).toBeVisible();
});

test('Cricket shows marks and finishes when the last Bull closes', async ({ page }) => {
  const triple = (sector: number): Dart => ({ kind: 'number', sector, multiplier: 3 });
  const miss: Dart = { kind: 'miss' };
  const approaches: readonly (readonly Dart[])[] = [
    [triple(20), triple(19), triple(18)],
    [miss, miss, miss],
    [triple(17), triple(16), triple(15)],
    [miss, miss, miss],
    [{ kind: 'bull', multiplier: 2 }, miss, miss],
    [miss, miss, miss],
  ];
  const turns = approaches.map((darts, index): TurnRecord => ({
    side: index % 2 === 0 ? 'A' : 'B',
    playerId: id(index % 2 === 0 ? 1 : 2),
    input: { kind: 'darts', darts },
  }));
  await page.addInitScript(
    (data) => localStorage.setItem('darts.app-state', data),
    preparedMatch({ mode: 'cricket' }, turns),
  );
  await page.goto(route);
  await expect(page.getByRole('row', { name: 'Bull 2 / 3 0 / 3' })).toBeVisible();
  await expect(page.getByLabel('Сумма подхода')).toHaveCount(0);
  await page.getByRole('button', { name: '25', exact: true }).click();
  await page.getByRole('button', { name: 'Подтвердить подход' }).click();
  await expect(page.getByText('Победитель · Анна')).toBeVisible();
});

test('21 groups penalties per side and reverses the last mark on undo', async ({ page }) => {
  await page.addInitScript(
    (data) => localStorage.setItem('darts.app-state', data),
    preparedMatch({ mode: '21', penaltyLimit: 7 }, []),
  );
  await page.goto(route);
  const marks = page.locator('.marks');
  await expect(marks.locator('svg')).toHaveCount(0);
  for (let count = 1; count <= 7; count++) {
    await page.getByLabel('Сумма подхода').fill('0');
    await page.getByRole('button', { name: 'Записать сумму' }).click();
    const side = marks.nth((count - 1) % 2);
    const penalties = Math.ceil(count / 2);
    await expect(side).toHaveAccessibleName(`Штрафы: ${penalties} из 7`);
    await expect(side.locator('svg')).toHaveCount(penalties === 4 ? 2 : 1);
    await expect(side.locator('path')).toHaveCount(penalties === 1 ? 1 : penalties === 4 ? 3 : 2);
    await expect(side.locator('circle')).toHaveCount(penalties >= 3 ? 1 : 0);
  }
  for (const width of [320, 390, 768, 820, 1280, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(
      await page.locator('button, a, input').evaluateAll((elements) =>
        elements.every((el) => {
          const { width, height } = el.getBoundingClientRect();
          return width >= 48 && height >= 48;
        }),
      ),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByRole('button', { name: 'Подтвердить подход' })).toBeInViewport({
    ratio: 1,
  });
  await page.getByRole('button', { name: 'Отменить последний подход' }).click();
  await expect(marks.first().locator('svg')).toHaveCount(1);
  await expect(marks.first().locator('circle')).toHaveCount(1);
});
