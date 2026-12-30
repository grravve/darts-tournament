import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyState } from '../../application/persistence/app-state';
import type { AppStateRepository } from '../../application/persistence/app-state-repository';
import { encodeState } from '../../infrastructure/persistence/state-envelope';
import { APP_STATE_REPOSITORY, AppStore, UI_PREFERENCES } from './app-store';

const time = '2026-12-29T12:00:00.000Z';
const player = { id: '00000000-0000-4000-8000-000000000001', name: 'Анна', createdAt: time };

describe('AppStore persistence', () => {
  let repository: AppStateRepository;

  beforeEach(() => {
    repository = {
      load: vi.fn(async () => null),
      loadBackup: vi.fn(async () => null),
      save: vi.fn(async () => undefined),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: APP_STATE_REPOSITORY, useValue: repository },
        { provide: UI_PREFERENCES, useValue: { loadDensity: () => 'large' } },
      ],
    });
  });
  afterEach(() => TestBed.resetTestingModule());

  async function ready(): Promise<AppStore> {
    const store = TestBed.inject(AppStore);
    await vi.waitFor(() => expect(store.phase()).toBe('ready'));
    return store;
  }

  const legacy = JSON.stringify({
    schemaVersion: 1,
    updatedAt: time,
    data: { players: [player], teams: [], tournaments: [], settings: { density: 'touch' } },
  });

  it('migrates once, retaining the exact original for backup and accepting legacy imports', async () => {
    vi.mocked(repository.load).mockResolvedValue(legacy);
    const store = await ready();
    expect(store.snapshot()).toEqual({ ...emptyState(), players: [player] });
    expect(repository.save).toHaveBeenCalledWith(store.exportContents(), legacy, true);
    expect(JSON.parse(store.exportContents()).schemaVersion).toBe(2);
    expect(await store.importContents(legacy)).toBe(true);
    expect(store.snapshot().players).toEqual([player]);
  });

  it('protects the original when a migration cannot be saved', async () => {
    vi.mocked(repository.load).mockResolvedValue(legacy);
    vi.mocked(repository.save).mockRejectedValue(new Error('Disk full'));
    const store = TestBed.inject(AppStore);
    await vi.waitFor(() => expect(store.phase()).toBe('protected'));
    expect(repository.loadBackup).not.toHaveBeenCalled();
    expect(store.canEdit()).toBe(false);
    expect(await store.importContents(legacy)).toBe(false);
    expect(repository.save).toHaveBeenCalledTimes(1);
  });

  it.each(['{"schemaVersion":3}', '{"schemaVersion":1}', null])(
    'protects against rollback when primary is unsupported or unreadable (%s)',
    async (primary) => {
      if (primary === null) vi.mocked(repository.load).mockRejectedValue(new Error('Read failed'));
      else vi.mocked(repository.load).mockResolvedValue(primary);
      vi.mocked(repository.loadBackup).mockResolvedValue(legacy);
      const store = TestBed.inject(AppStore);
      await vi.waitFor(() => expect(store.phase()).toBe('protected'));
      expect(repository.loadBackup).not.toHaveBeenCalled();
      expect(await store.selectDensity('large')).toEqual({ kind: 'rejected' });
      expect(await store.importContents(legacy)).toBe(false);
      expect(repository.save).not.toHaveBeenCalled();
    },
  );

  it('uses the old density for a new repository and saves it in the new state', async () => {
    const store = await ready();
    expect(store.density()).toBe('large');
    expect(await store.selectDensity('standard')).toEqual({ kind: 'saved' });
    expect(repository.save).toHaveBeenCalledWith(
      expect.stringContaining('"density":"standard"'),
      null,
      false,
    );
    expect(store.density()).toBe('standard');
  });

  it('publishes the new snapshot after a successful write and rejects overlapping actions', async () => {
    let release!: () => void;
    vi.mocked(repository.save).mockReturnValueOnce(
      new Promise<void>((complete) => {
        release = complete;
      }),
    );
    const store = await ready();
    const writing = store.dispatch({ type: 'player.add', id: player.id, name: player.name, time });
    expect(store.busy()).toBe(true);
    expect(store.snapshot().players).toEqual([]);
    expect(await store.selectDensity('standard')).toEqual({ kind: 'rejected' });
    release();
    expect(await writing).toEqual({ kind: 'saved' });
    expect(store.snapshot().players).toEqual([player]);
  });

  it('keeps the previous snapshot on save failure and allows a retry', async () => {
    const store = await ready();
    vi.mocked(repository.save).mockRejectedValueOnce(new Error('Disk full'));
    await store.selectDensity('touch');
    expect(store.density()).toBe('large');
    expect(store.error()).toContain('Не удалось сохранить');
    await store.selectDensity('touch');
    expect(store.density()).toBe('touch');
  });

  it('loads the last valid backup when primary data is damaged', async () => {
    vi.mocked(repository.load).mockResolvedValue('{');
    vi.mocked(repository.loadBackup).mockResolvedValue(
      encodeState({ ...emptyState(), players: [player] }, time),
    );
    const store = await ready();
    expect(store.snapshot().players).toEqual([player]);
    expect(store.error()).toContain('резервной копии');
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('leaves stored data alone on an invalid import and backs it up on a valid import', async () => {
    const previous = encodeState({ ...emptyState(), players: [player] }, time);
    vi.mocked(repository.load).mockResolvedValue(previous);
    const store = await ready();
    expect(await store.importContents('{"schemaVersion":3}')).toBe(false);
    expect(store.snapshot().players).toEqual([player]);
    expect(repository.save).not.toHaveBeenCalled();
    expect(await store.importContents(encodeState(emptyState('large'), time))).toBe(true);
    expect(repository.save).toHaveBeenCalledWith(expect.any(String), previous, true);
    expect(store.snapshot()).toEqual(emptyState('large'));
  });
});
