import { expect, test } from '@playwright/test';

for (const [width, height] of [
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [390, 844],
] as const) {
  test(`touch controls at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/#/settings');
    const large = page.getByRole('button', { name: 'Крупный' });
    await large.tap();
    await expect(large).toHaveAttribute('aria-pressed', 'true');
    const minButton = await page
      .getByRole('button')
      .evaluateAll((buttons) =>
        Math.min(...buttons.map((button) => button.getBoundingClientRect().height)),
      );
    expect(minButton).toBeGreaterThanOrEqual(80);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.reload();
    await expect(large).toHaveAttribute('aria-pressed', 'true');
  });
}

test('hiding navigation expands the workspace and keeps fullscreen available', async ({ page }) => {
  await page.goto('/#/settings');
  const sidebar = page.getByRole('navigation', { name: 'Основная навигация' });
  const workspace = page.getByRole('main');
  await expect(sidebar).toBeVisible();
  const width = await workspace.evaluate((element) => element.clientWidth);
  await page.getByRole('button', { name: 'Скрыть меню' }).tap();
  await expect(sidebar).toBeHidden();
  await expect(page.getByRole('button', { name: 'На весь экран' })).toBeVisible();
  expect(await workspace.evaluate((element) => element.clientWidth)).toBeGreaterThan(width);
  await page.getByRole('button', { name: 'Показать меню' }).tap();
  await expect(sidebar.getByRole('link', { name: 'Настройки' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('sidebar stays at the window edge when the workspace is centered', async ({ page }) => {
  await page.goto('/#/settings');
  const menu = page.getByRole('navigation', { name: 'Основная навигация' });
  const main = page.getByRole('main');
  for (const density of ['Стандартный', 'Сенсорный', 'Крупный']) {
    await page.getByRole('button', { name: density, exact: true }).click();
    for (const width of [1600, 1920, 2560]) {
      await page.setViewportSize({ width, height: 1080 });
      await expect(menu).toBeVisible();
      const bounds = await menu.evaluate((el) => el.getBoundingClientRect().toJSON());
      expect(bounds.left).toBe(40);
      expect(await main.evaluate((el) => el.getBoundingClientRect().left)).toBeGreaterThanOrEqual(
        bounds.right,
      );
    }
    await menu.getByRole('link', { name: 'Турниры', exact: true }).click();
    await expect(menu).toHaveCSS('position', 'sticky');
    expect(await menu.evaluate((el) => el.getBoundingClientRect().left)).toBe(40);
    await menu.getByRole('link', { name: 'Настройки' }).click();
  }
  await page.setViewportSize({ width: 980, height: 800 });
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: 'Показать меню' }).tap();
  await expect(menu).toBeVisible();
  await menu.getByRole('link', { name: 'Турниры', exact: true }).tap();
  await expect(menu).toBeHidden();
});

test('header controls stay at opposite window edges with or without navigation', async ({
  page,
}) => {
  await page.goto('/#/settings');
  const toggle = page.locator('.header .menu-toggle');
  const brand = page.locator('.header .wordmark');
  const fullscreen = page.getByRole('button', { name: 'На весь экран' });
  for (const [density, size] of [
    ['Стандартный', 48],
    ['Сенсорный', 64],
    ['Крупный', 80],
  ] as const) {
    await page.getByRole('button', { name: density, exact: true }).click();
    await expect(toggle).toHaveCSS('width', `${size}px`);
    for (const width of [1600, 1920, 2560]) {
      await page.setViewportSize({ width, height: 1080 });
      for (const expanded of ['true', 'false']) {
        await expect(toggle).toHaveAttribute('aria-expanded', expanded);
        const menu = await toggle.evaluate((el) => el.getBoundingClientRect().toJSON());
        expect(menu.left).toBe(40);
        await expect(brand).toBeVisible();
        expect(await brand.evaluate((el) => el.getBoundingClientRect().left)).toBe(menu.right + 12);
        expect(await fullscreen.evaluate((el) => el.getBoundingClientRect().right)).toBe(
          width - 40,
        );
        await toggle.click();
      }
    }
  }
});
