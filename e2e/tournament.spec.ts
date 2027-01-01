import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function addPlayer(page: Page, name: string): Promise<void> {
  await page.getByLabel('Имя игрока').fill(name);
  await page.getByRole('button', { name: 'Добавить игрока' }).click();
  await expect(page.getByRole('button', { name: `Изменить игрока ${name}` })).toBeVisible();
}

test('creates a tournament, resumes a draft approach, and finishes with a historical lineup', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/directory');
  await addPlayer(page, 'Анна');
  await addPlayer(page, 'Борис');
  await page.getByRole('button', { name: 'На весь экран' }).focus();
  await expect(page.getByRole('button', { name: 'На весь экран' })).toBeFocused();
  const menu = page.getByRole('button', { name: 'Показать меню' });
  await menu.tap();
  await page.getByRole('link', { name: 'Турниры', exact: true }).click();
  await page.getByRole('link', { name: 'Новый турнир' }).click();
  await page.getByLabel('Название', { exact: true }).fill('Вечерний кубок');
  const eggs = page.getByLabel('Яиц до проигрыша');
  await expect(eggs).toHaveValue('2');
  await expect(page.locator('#egg-help')).toHaveCount(0);
  const initialTop = await eggs.evaluate((input: HTMLInputElement) => input.offsetTop);
  await eggs.clear();
  await expect(page.locator('#egg-help')).toBeVisible();
  expect(await eggs.evaluate((input: HTMLInputElement) => input.offsetTop)).toBe(initialTop);
  await expect(page.getByRole('button', { name: 'Сохранить черновик' })).toBeDisabled();
  await eggs.fill('1.5');
  await expect(page.getByRole('button', { name: 'Сохранить черновик' })).toBeDisabled();
  await eggs.fill('1');
  await page.getByRole('checkbox', { name: 'Анна', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Борис', exact: true }).check();
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();
  await page.getByRole('button', { name: 'Запустить турнир' }).click();
  await page.getByRole('link', { name: 'Матч Анна — Борис' }).click();
  await page.getByRole('button', { name: 'Начинает Анна' }).click();
  const buttons = page.getByRole('group', { name: 'Секторы' }).getByRole('button');
  await expect(buttons).toHaveCount(20);
  const sizes = await buttons.evaluateAll((elements) =>
    elements.map((element) => {
      const { width, height } = element.getBoundingClientRect();
      return Math.min(width, height);
    }),
  );
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(48);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  for (const width of [1024, 1280, 1920, 390]) {
    await page.setViewportSize({ width, height: 720 });
    const grid = page.getByRole('group', { name: 'Секторы' });
    expect(await grid.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(
      await grid.evaluate((el) => el.clientWidth),
    );
    expect(await buttons.evaluateAll((els) => Math.min(...els.map((el) => el.getBoundingClientRect().width)))).toBeGreaterThanOrEqual(48);
  }
  await page.setViewportSize({ width: 390, height: 844 });

  await page.getByRole('button', { name: '0', exact: true }).tap();
  await page.getByRole('button', { name: 'Отменить бросок' }).waitFor();
  await expect(page.getByRole('button', { name: 'Отменить бросок' })).toBeEnabled();
  await page.reload();
  await expect(page.locator('.dart-strip strong')).toHaveText('0');
  await expect(page.locator('.draft-total b')).toHaveText('0');
  await page.getByRole('button', { name: '0', exact: true }).tap();
  await expect(page.locator('.dart-strip strong')).toHaveCount(2);
  await page.getByRole('button', { name: '0', exact: true }).tap();
  await expect(page.locator('.limit')).toHaveText('Яиц до проигрыша · 1');
  for (const points of [21, 0, 21, 0]) {
    await expect(page.getByLabel('Сумма подхода')).toHaveValue('');
    await page.getByLabel('Сумма подхода').fill(String(points));
    await page.getByRole('button', { name: 'Записать сумму' }).click();
  }
  await expect(page.locator('.marks').first().locator('circle')).toHaveCount(1);
  await expect(page.getByText('Победитель · Борис')).toBeVisible();
  await page.getByRole('link', { name: 'Вернуться к турниру' }).click();
  await page.getByRole('button', { name: 'Завершить турнир' }).click();
  await expect(page.getByText('Завершён', { exact: true }).first()).toBeVisible();

  await menu.tap();
  await page.getByRole('link', { name: 'Участники', exact: true }).click();
  await page.getByRole('button', { name: 'Изменить игрока Анна' }).click();
  await page.getByLabel('Имя игрока').fill('Анна Новая');
  await page.getByRole('button', { name: 'Сохранить игрока' }).click();
  await expect(page.getByRole('button', { name: 'Изменить игрока Анна Новая' })).toBeVisible();
  await menu.tap();
  await page.getByRole('link', { name: 'История', exact: true }).click();
  const progress = page.getByRole('progressbar');
  await expect(progress).toHaveJSProperty('value', 1);
  await expect(progress).toHaveJSProperty('max', 1);
  await page.getByRole('link', { name: 'Открыть турнир' }).click();
  await expect(page.getByRole('link', { name: 'Матч Анна — Борис' })).toBeVisible();
});

test('exports and restores JSON and rejects a bad file without replacing current data', async ({
  page,
}) => {
  await page.goto('/#/directory');
  await addPlayer(page, 'Анна');
  await page.getByRole('link', { name: 'Настройки', exact: true }).click();
  const [backup] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Экспорт JSON' }).click(),
  ]);
  const exported = await backup.path();
  await page.getByRole('link', { name: 'Участники', exact: true }).click();
  await addPlayer(page, 'Борис');
  await page.getByRole('link', { name: 'Настройки', exact: true }).click();
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await expect(page.getByText('Файл не удалось прочитать как JSON.')).toBeVisible();
  await picker.setInputFiles(exported);
  await page.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page.getByRole('link', { name: 'Участники', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Изменить игрока Борис' })).toBeVisible();

  await page.getByRole('link', { name: 'Настройки', exact: true }).click();
  await picker.setInputFiles(exported);
  await page.getByRole('button', { name: 'Заменить данные' }).click();
  await expect(page.getByRole('status')).toHaveText('Данные восстановлены из файла.');
  await page.getByRole('link', { name: 'Участники', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Изменить игрока Анна' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Изменить игрока Борис' })).toHaveCount(0);
});

test('creates doubles teams and honors the selected order of their pair', async ({ page }) => {
  await page.goto('/#/directory');
  for (const name of ['Анна', 'Борис', 'Вера', 'Глеб']) await addPlayer(page, name);
  for (const [team, first, second] of [
    ['Север', 'Анна', 'Борис'],
    ['Юг', 'Вера', 'Глеб'],
  ] as const) {
    await page.getByLabel('Название команды').fill(team);
    await page.getByRole('checkbox', { name: first, exact: true }).check();
    await page.getByRole('checkbox', { name: second, exact: true }).check();
    await page.getByRole('button', { name: 'Добавить команду' }).click();
    await expect(page.getByRole('button', { name: `Изменить команду ${team}` })).toBeVisible();
  }
  await page.getByRole('link', { name: 'Турниры', exact: true }).click();
  await page.getByRole('link', { name: 'Новый турнир' }).click();
  await page.getByLabel('Название', { exact: true }).fill('Парный кубок');
  await page.getByRole('combobox', { name: 'Разряд', exact: true }).selectOption('doubles');
  await page
    .getByRole('combobox', { name: 'Формат', exact: true })
    .selectOption('single-elimination');
  await page.getByRole('checkbox', { name: 'Север', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Юг', exact: true }).check();
  await page
    .getByRole('combobox', { name: 'Первый игрок · Север' })
    .selectOption({ label: 'Борис' });
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();
  await page.getByRole('button', { name: 'Запустить турнир' }).click();
  await expect(page.getByText('Борис / Анна', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Матч Север — Юг' }).click();
  await page.getByRole('button', { name: 'Начинает Север' }).click();
  await expect(page.getByText('Ход игрока Борис')).toBeVisible();
});

test('directory search filters names without changing the team roster', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/#/directory');
  await addPlayer(page, 'Анна');
  await addPlayer(page, 'Борис');
  const search = page.getByRole('searchbox');
  await search.fill('  анН ');
  await expect(page.getByRole('button', { name: 'Изменить игрока Анна' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Изменить игрока Борис' })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Борис' })).toBeVisible();
  await search.clear();
  await expect(page.getByRole('button', { name: 'Изменить игрока Борис' })).toBeVisible();
});

test('aligns each bracket slot with its two sources, including automatic advances', async ({
  page,
}) => {
  const players = ['Анна', 'Борис', 'Вера', 'Глеб', 'Дарья', 'Егор'];
  await page.goto('/#/directory');
  for (const name of players) await addPlayer(page, name);
  await page.getByRole('link', { name: 'Турниры', exact: true }).click();
  await page.getByRole('link', { name: 'Новый турнир' }).click();
  await page.getByLabel('Название', { exact: true }).fill('Кубок');
  await page.getByLabel('Формат').selectOption('single-elimination');
  for (const name of players) await page.getByRole('checkbox', { name, exact: true }).check();
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();
  await page.getByRole('button', { name: 'Запустить турнир' }).click();
  const bracket = page.getByRole('region', { name: 'Турнирная сетка' });
  await expect(bracket.getByText('Проход без игры')).toHaveCount(2);
  await expect(bracket.locator('.stage').nth(1).locator('.player')).toHaveText([
    'Анна',
    '—',
    'Глеб',
    '—',
  ]);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await bracket.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(width);
    const columns = await bracket.locator('.stage').evaluateAll((stages) =>
      stages.map((stage) =>
        Array.from(stage.querySelectorAll('.player'), (player) => {
          const rect = player.getBoundingClientRect();
          return rect.top + rect.height / 2;
        }),
      ),
    );
    expect(columns.map((column) => column.length)).toEqual([8, 4, 2, 1]);
    columns.slice(1).forEach((column, i) => {
      const sources = columns[i] ?? [];
      column.forEach((y, j) => {
        const midpoint = ((sources[2 * j] ?? NaN) + (sources[2 * j + 1] ?? NaN)) / 2;
        expect(Math.abs(midpoint - y)).toBeLessThan(1);
      });
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});

test('opens participants from the empty dashboard and the sidebar', async ({ page }) => {
  await page.goto('/#/tournaments');
  await expect(
    page.getByText('Добавьте игроков в разделе «Участники»', { exact: false }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Открыть раздел «Участники»' }).click();
  await expect(page).toHaveURL(/#\/directory$/);
  await expect(page.getByRole('heading', { name: 'Участники', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Турниры', exact: true }).click();
  await page.getByRole('link', { name: 'Участники', exact: true }).click();
  await expect(page).toHaveURL(/#\/directory$/);
});
