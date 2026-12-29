import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, expect } from '@playwright/test';

const userData = await mkdtemp(join(tmpdir(), 'darts-desktop-'));
const executablePath = process.env.DARTS_DESKTOP_EXE;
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
    const contents = JSON.parse(await readFile(join(userData, 'tournament-state.json'), 'utf8'));
    expect(contents.schemaVersion).toBe(1);
    expect(contents.data.players[0].name).toBe('Анна');
  } finally {
    await app.close();
  }

  const restored = await launch();
  try {
    const page = await restored.firstWindow();
    await restored.context().setOffline(true);
    await page.getByRole('link', { name: 'Справочник', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Изменить игрока Анна' })).toBeVisible();
  } finally {
    await restored.close();
  }
} finally {
  await rm(userData, { recursive: true, force: true });
}
