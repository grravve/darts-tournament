import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import type {
  Density,
  UiPreferencesRepository,
} from '../../application/persistence/ui-preferences';
import { AppStore, UI_PREFERENCES } from './app-store';

describe('AppStore UI preferences', () => {
  let preferences: UiPreferencesRepository;

  beforeEach(() => {
    preferences = { loadDensity: vi.fn((): Density => 'touch'), saveDensity: vi.fn() };
    TestBed.configureTestingModule({
      providers: [{ provide: UI_PREFERENCES, useValue: preferences }],
    });
  });
  afterEach(() => TestBed.resetTestingModule());

  it('initializes the density from the platform adapter', () => {
    vi.mocked(preferences.loadDensity).mockReturnValue('large');
    expect(TestBed.inject(AppStore).density()).toBe('large');
  });

  it('commits the changed density after a successful save', () => {
    const store = TestBed.inject(AppStore);
    store.selectDensity('standard');
    expect(preferences.saveDensity).toHaveBeenCalledWith('standard');
    expect(store.density()).toBe('standard');
  });

  it('keeps the previous setting when persistence fails', () => {
    vi.mocked(preferences.saveDensity).mockImplementation(() => {
      throw new Error('IO failure');
    });
    const store = TestBed.inject(AppStore);
    store.selectDensity('large');
    expect(store.density()).toBe('touch');
    expect(store.message()).toContain('Не удалось сохранить');
  });
});
