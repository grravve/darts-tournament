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
