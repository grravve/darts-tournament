import { expect, test } from '@playwright/test';
import type { Dart } from '../src/domain/games/dart';
import type { GameConfig } from '../src/domain/games/game-config';
import type { TurnRecord } from '../src/domain/matches/match';
import type { AppState } from '../src/application/persistence/app-state';
import { encodeState } from '../src/infrastructure/persistence/state-envelope';

const date = '2026-12-29T12:00:00.000Z';
const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;

function preparedMatch(
  game: GameConfig,
  turns: readonly TurnRecord[],
  density: AppState['settings']['density'] = 'touch',
) {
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
    statistics: {},
    settings: { density },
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

test('501 requires a double for checkout and automatically records a bust', async ({ page }) => {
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
  await page.getByRole('button', { name: 'x3', exact: true }).click();
  await page.getByRole('button', { name: 'Сектор 20', exact: true }).click();
  await expect(page.getByText('Перебор.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Отменить бросок' }).click();
  await page.getByRole('button', { name: 'x2', exact: true }).click();
  await page.getByRole('button', { name: 'Сектор 20', exact: true }).click();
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
  await page.getByRole('button', { name: '50', exact: true }).click();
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
    await expect(side).toHaveAccessibleName(
      `Яйца: ${['черта', 'крест', '1', '1 + черта'][penalties - 1]}`,
    );
    await expect(side.locator('svg')).toHaveCount(penalties === 4 ? 2 : 1);
    await expect(side.locator('path')).toHaveCount(penalties === 1 ? 1 : penalties === 4 ? 3 : 2);
    await expect(side.locator('circle')).toHaveCount(penalties >= 3 ? 1 : 0);
  }
  for (const width of [320, 390, 768, 820, 1280, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(
      await page
        .locator('button, a, input')
        .filter({ visible: true })
        .evaluateAll((elements) =>
          elements.every((el) => {
            const { width, height } = el.getBoundingClientRect();
            return width >= 48 && height >= 48;
          }),
        ),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByRole('button', { name: '50', exact: true })).toBeInViewport({
    ratio: 1,
  });
  await page.getByRole('button', { name: 'Отменить последний подход' }).click();
  await expect(marks.first().locator('svg')).toHaveCount(1);
  await expect(marks.first().locator('circle')).toHaveCount(1);
});

test('multipliers apply only to the next sector and can be deselected', async ({ page }) => {
  await page.addInitScript(
    (data) => localStorage.setItem('darts.app-state', data),
    preparedMatch({ mode: '21', penaltyLimit: 15 }, []),
  );
  await page.goto(route);
  const x2 = page.getByRole('button', { name: 'x2', exact: true });
  const x3 = page.getByRole('button', { name: 'x3', exact: true });
  const sector = page.getByRole('button', { name: 'Сектор 20', exact: true });
  expect(await sector.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(64);
  const sum = page.locator('.draft-total b');
  const darts = page.locator('.dart-strip strong');
  await expect(page.getByText('Ход игрока Анна')).toBeVisible();
  await x2.click();
  await sector.click();
  await expect(sum).toHaveText('40');
  await expect(x2).toHaveAttribute('aria-pressed', 'false');
  await sector.click();
  await expect(darts).toHaveText(['D20', '20']);
  await expect(sum).toHaveText('60');
  await page.getByRole('button', { name: 'Отменить бросок' }).click();
  await expect(sum).toHaveText('40');
  await sector.click();
  await x3.click();
  await x3.click();
  await sector.click();
  await expect(page.locator('.dart-strip strong')).toHaveCount(0);
  await expect(sum).toHaveCount(0);
  await expect(page.locator('.history-leg li span')).toHaveText('D20 · 20 · 20');
  await expect(page.locator('.threshold strong')).toHaveText('80');
});

test('touch mode records one throw on release and cancels abandoned holds', async ({ page }) => {
  await page.addInitScript(
    (data) => localStorage.setItem('darts.app-state', data),
    preparedMatch({ mode: '21', penaltyLimit: 15 }, []),
  );
  await page.goto(route);
  const sector = page.getByRole('button', { name: 'Сектор 20', exact: true });
  const picker = page.locator('.sector-picker');
  const darts = page.locator('.dart-strip strong');
  await sector.scrollIntoViewIfNeeded();
  const box = (await sector.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(picker.locator('span')).toHaveText(['×2', '×3']);
  await page.mouse.up();
  await expect(picker).toHaveCount(0);
  await expect(darts).toHaveCount(0);

  await page.mouse.down();
  await expect(picker).toBeVisible();
  await page.mouse.move(x - 24, y);
  await expect(picker.locator('.chosen')).toHaveText('×2');
  await expect(darts).toHaveCount(0);
  await page.mouse.up();
  await expect(darts).toHaveText(['D20']);

  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(picker).toBeVisible();
  await page.mouse.move(x + 24, y);
  await expect(picker.locator('.chosen')).toHaveText('×3');
  await page.mouse.up();
  await expect(darts).toHaveText(['D20', 'T20']);
  await expect(picker).toHaveCount(0);

  await sector.press('Enter');
  await expect(page.locator('.history-leg li span')).toHaveText('D20 · T20 · 20');
});

test('a finger can choose ×2 on an edge sector in the mobile layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(
    (data) => localStorage.setItem('darts.app-state', data),
    preparedMatch({ mode: '21', penaltyLimit: 15 }, []),
  );
  await page.goto(route);
  const sector = page.getByRole('button', { name: 'Сектор 1', exact: true });
  await sector.scrollIntoViewIfNeeded();
  const box = (await sector.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + 8, y: box.y + box.height / 2 }],
  });
  const double = page.locator('.sector-picker .double');
  await expect(double).toBeVisible();
  await expect(double).toHaveCSS('opacity', '1');
  const target = (await double.boundingBox())!;
  expect(target.x).toBeGreaterThanOrEqual(0);
  expect(target.width).toBeGreaterThanOrEqual(48);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: target.x + target.width / 2, y: target.y + target.height / 2 }],
  });
  await expect(double).toHaveClass(/chosen/);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const darts = page.locator('.dart-strip strong');
  await expect(darts).toHaveText(['D1']);

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + 8, y: box.y + box.height / 2 }],
  });
  await expect(double).toBeVisible();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect(double).toHaveCount(0);
  await expect(darts).toHaveText(['D1']);
  await sector.tap();
  await expect(darts).toHaveText(['D1', '1']);
});

test('standard mode keeps the regular sector click after a hold', async ({ page }) => {
  await page.addInitScript(
    (data) => localStorage.setItem('darts.app-state', data),
    preparedMatch({ mode: '21', penaltyLimit: 15 }, [], 'standard'),
  );
  await page.goto(route);
  const sector = page.getByRole('button', { name: 'Сектор 20', exact: true });
  await sector.hover();
  await page.clock.install();
  await page.mouse.down();
  await page.clock.runFor(300);
  await expect(page.locator('.sector-picker')).toBeHidden();
  await page.mouse.up();
  await expect(page.locator('.dart-strip strong')).toHaveText(['20']);
});

test('five eggs fit in one row for each side, with more on a second row', async ({ page }) => {
  const turns = Array.from({ length: 30 }, (_, i): TurnRecord => ({
    side: i % 2 === 0 ? 'A' : 'B',
    playerId: id((i % 2) + 1),
    input: { kind: 'total', points: 0 },
  }));
  await page.addInitScript(
    (data) => localStorage.setItem('darts.app-state', data),
    preparedMatch({ mode: '21', penaltyLimit: 18 }, turns),
  );
  await page.goto(route);
  await expect(page.locator('.marks circle')).toHaveCount(10);
  for (const width of [320, 390, 768, 801, 1280, 1920]) {
    await page.setViewportSize({ width, height: 720 });
    const players = page.locator('.score-side');
    expect(await players.last().evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(
      await players.first().evaluate((el) => el.getBoundingClientRect().bottom),
    );
    for (const side of await page.locator('.marks').all()) {
      expect(
        await side.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const marks = Array.from(el.querySelectorAll('svg'), (s) => s.getBoundingClientRect());
          return marks.every(
            (m) =>
              m.top === marks[0]?.top &&
              m.width >= 32 &&
              m.left >= rect.left &&
              m.right <= rect.right,
          );
        }),
      ).toBe(true);
    }
  }
  await page.getByLabel('Сумма подхода').fill('0');
  await page.getByRole('button', { name: 'Записать сумму' }).click();
  const marks = page.locator('.marks').first().locator('svg');
  await expect(marks).toHaveCount(6);
  expect(await marks.last().evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(
    await marks.first().evaluate((el) => el.getBoundingClientRect().top),
  );
});

test('legacy drafts round up to a whole egg and save only whole eggs', async ({ page }) => {
  const data = encodeState(
    {
      players: [],
      teams: [],
      statistics: {},
      settings: { density: 'touch' },
      tournaments: [
        {
          id: id(3),
          name: 'Кубок',
          lifecycle: 'draft',
          entries: [],
          config: {
            division: 'singles',
            format: { kind: 'round-robin' },
            legsToWin: 1,
            game: { mode: '21', penaltyLimit: 7 },
          },
        },
      ],
    },
    date,
  );
  await page.addInitScript((state) => localStorage.setItem('darts.app-state', state), data);
  await page.goto('/#/tournaments/' + id(3) + '/edit');
  const eggs = page.getByLabel('Яиц до проигрыша');
  const save = page.getByRole('button', { name: 'Сохранить черновик' });
  const edit = page.getByRole('link', { name: 'Изменить черновик' });
  await expect(eggs).toHaveValue('3');
  await save.click();
  await edit.click();
  await expect(eggs).toHaveValue('3');
  await eggs.fill('4');
  await save.click();
  await edit.click();
  await expect(eggs).toHaveValue('4');
});
