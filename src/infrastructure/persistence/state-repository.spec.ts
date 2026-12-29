import { describe, expect, it } from 'vitest';
import { BrowserStateRepository } from './state-repository';

describe('Browser state repository', () => {
  function memoryStorage() {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
  }

  it('stores a backup on import and restores the current data on a new session', async () => {
    const storage = memoryStorage();
    const first = new BrowserStateRepository(storage);
    expect(await first.load()).toBeNull();
    await first.save('previous', null, false);
    await first.save('imported', 'previous', true);
    const next = new BrowserStateRepository(storage);
    expect(await next.load()).toBe('imported');
    expect(await next.loadBackup()).toBe('previous');
  });

  it('protects another tab’s newer data against a stale write', async () => {
    const storage = memoryStorage();
    const first = new BrowserStateRepository(storage);
    const second = new BrowserStateRepository(storage);
    await first.load();
    await second.load();
    await second.save('newer', null, false);
    await expect(first.save('stale', null, false)).rejects.toThrow('Stored data changed');
    expect(await first.load()).toBe('newer');
  });
});
