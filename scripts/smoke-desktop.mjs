import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, expect } from '@playwright/test';

const userData = await mkdtemp(join(tmpdir(), 'darts-desktop-'));
const executablePath = process.env.DARTS_DESKTOP_EXE;
const primary = join(userData, 'tournament-state.json');
const scale = process.env.DARTS_DESKTOP_SCALE;

async function launch() {
  return _electron.launch({
    executablePath,
    args: [
      ...(executablePath ? [] : ['.']),
      `--user-data-dir=${userData}`,
      ...(scale ? [`--force-device-scale-factor=${scale}`] : []),
    ],
  });
}

try {
  const app = await launch();
  try {
    const page = await app.firstWindow();
    await app.context().setOffline(true);
    if (scale) {
      expect(await page.evaluate(() => globalThis.devicePixelRatio)).toBeCloseTo(Number(scale));
    }
    await page.getByRole('link', { name: 'Справочник', exact: true }).click();
    await expect(page).toHaveURL(/\/index\.html#\/directory$/);
    await page.getByLabel('Имя игрока').fill('Анна');
    const add = page.getByRole('button', { name: 'Добавить игрока' });
    const target = await add.boundingBox();
    expect(Math.min(target?.width ?? 0, target?.height ?? 0)).toBeGreaterThanOrEqual(48);
    await add.click();
    await expect(page.getByRole('button', { name: 'Изменить игрока Анна' })).toBeVisible();
    await expect
      .poll(async () => JSON.parse(await readFile(primary, 'utf8').catch(() => 'null')))
      .toMatchObject({ schemaVersion: 2, data: { players: [{ name: 'Анна' }] } });
  } finally {
    await app.close();
  }

  // Check the unmodified save before exercising migration from the legacy format.
  const restarted = await launch();
  try {
    await restarted.context().setOffline(true);
    const page = await restarted.firstWindow();
    await page.getByRole('link', { name: 'Справочник', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Изменить игрока Анна' })).toBeVisible();
  } finally {
    await restarted.close();
  }

  const legacy = JSON.parse(await readFile(primary, 'utf8'));
  legacy.schemaVersion = 1;
  delete legacy.data.statistics;
  await writeFile(primary, JSON.stringify(legacy));

  const restored = await launch();
  try {
    const page = await restored.firstWindow();
    await restored.context().setOffline(true);
    await page.getByRole('link', { name: 'Справочник', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Изменить игрока Анна' })).toBeVisible();
    expect(await readFile(join(userData, 'tournament-state.before-v2.json'), 'utf8')).toBe(
      JSON.stringify(legacy),
    );
    expect(JSON.parse(await readFile(primary, 'utf8'))).toMatchObject({
      schemaVersion: 2,
      data: { ...legacy.data, statistics: {} },
    });
  } finally {
    await restored.close();
  }
} finally {
  await rm(userData, { recursive: true, force: true, maxRetries: 5 });
}
