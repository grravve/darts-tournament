import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { applyCommand } from '../../application/app-command';
import type { AppCommand } from '../../application/app-command';
import type { AppState } from '../../application/persistence/app-state';
import { emptyState } from '../../application/persistence/app-state';
import type { AppStateRepository } from '../../application/persistence/app-state-repository';
import type {
  Density,
  UiPreferencesRepository,
} from '../../application/persistence/ui-preferences';
import { encodeState, MAX_BACKUP_BYTES } from '../../infrastructure/persistence/state-envelope';
import { commandMessage } from './command-messages';

export const UI_PREFERENCES = new InjectionToken<UiPreferencesRepository>('ui-preferences');
export const APP_STATE_REPOSITORY = new InjectionToken<AppStateRepository>('app-state-repository');

export type DispatchOutcome =
  | { readonly kind: 'saved' }
  | { readonly kind: 'confirmationRequired'; readonly resetFixtureIds: readonly string[] }
  | { readonly kind: 'rejected' };

@Injectable({ providedIn: 'root' })
export class AppStore {
  private readonly legacyPreferences = inject(UI_PREFERENCES);
  private readonly repository = inject(APP_STATE_REPOSITORY);
  private readonly current = signal<AppState>(emptyState());
  private readonly phaseState = signal<'loading' | 'ready' | 'failed' | 'protected'>('loading');
  private readonly busyState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private lastSaved: string | null = null;
  readonly snapshot = this.current.asReadonly();
  readonly phase = this.phaseState.asReadonly();
  readonly busy = this.busyState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly density = computed(() => this.current().settings.density);
  readonly canEdit = computed(() => this.phase() === 'ready' && !this.busy());

  constructor() {
    void this.restore();
  }

  async dispatch(command: AppCommand): Promise<DispatchOutcome> {
    if (!this.canEdit()) return { kind: 'rejected' };
    this.errorState.set(null);
    const outcome = applyCommand(this.current(), command);
    if (!outcome.success) {
      this.errorState.set(commandMessage(outcome.error));
      return { kind: 'rejected' };
    }
    if (outcome.value.kind === 'confirmationRequired') return outcome.value;
    return (await this.save(outcome.value.state)) ? { kind: 'saved' } : { kind: 'rejected' };
  }

  selectDensity(value: Density): Promise<DispatchOutcome> {
    return this.dispatch({ type: 'settings.density', density: value });
  }

  exportContents(): string {
    return this.lastSaved ?? encodeState(this.current(), new Date().toISOString());
  }

  async importContents(contents: string): Promise<boolean> {
    if (this.busy() || this.phase() === 'loading' || this.phase() === 'protected') return false;
    this.busyState.set(true);
    try {
      const { decodeState } = await import('../../infrastructure/persistence/state-json');
      const data = decodeState(contents);
      if (!data.success) {
        this.errorState.set(commandMessage(data.error));
        return false;
      }
      return await this.save(data.value, true);
    } catch {
      this.errorState.set('Не удалось проверить файл.');
      return false;
    } finally {
      this.busyState.set(false);
    }
  }

  private async restore(): Promise<void> {
    let empty: boolean;
    try {
      const contents = await this.repository.load();
      empty = contents === null;
      if (contents !== null && (await this.accept(contents))) return;
    } catch {
      // An unreadable file may still contain newer data than the backup.
      this.phaseState.set('protected');
      this.errorState.set(
        'Не удалось прочитать данные. Запись заблокирована. Проверьте доступ к хранилищу и перезапустите приложение.',
      );
      return;
    }
    try {
      const backup = await this.repository.loadBackup();
      if (backup !== null && (await this.accept(backup, true))) {
        if (this.phase() === 'protected') return;
        this.errorState.set('Данные восстановлены из резервной копии.');
        return;
      }
      if (empty && backup === null) {
        this.current.set(emptyState(this.legacyDensity()));
        this.phaseState.set('ready');
        return;
      }
    } catch {
      // The settings screen still allows an explicit recovery from an exported file.
    }
    this.phaseState.set('failed');
    this.errorState.set(
      'Не удалось открыть хранилище. В настройках можно восстановить данные из JSON.',
    );
  }

  private legacyDensity(): Density {
    try {
      return this.legacyPreferences.loadDensity();
    } catch {
      return 'touch';
    }
  }

  private async accept(contents: string, backup = false): Promise<boolean> {
    const { readEnvelope } = await import('../../infrastructure/persistence/state-json');
    const decoded = readEnvelope(contents);
    if (!decoded.success) {
      if (decoded.error === 'INVALID_JSON' || decoded.error === 'INVALID_DATA') return false;
      this.phaseState.set('protected');
      this.errorState.set(
        commandMessage(decoded.error) + ' Запись заблокирована. Проверьте обновления приложения.',
      );
      return true;
    }
    this.lastSaved = contents;
    if (decoded.value.migrated && !backup) {
      if (!(await this.save(decoded.value.data, true))) {
        this.phaseState.set('protected');
        this.errorState.set(
          'Не удалось обновить формат данных. Исходный файл сохранён. Проверьте свободное место и перезапустите приложение.',
        );
      }
      return true;
    }
    this.current.set(decoded.value.data);
    this.phaseState.set('ready');
    return true;
  }

  private async save(state: AppState, importing = false): Promise<boolean> {
    this.errorState.set(null);
    this.busyState.set(true);
    try {
      const contents = encodeState(state, new Date().toISOString());
      if (new TextEncoder().encode(contents).length > MAX_BACKUP_BYTES) {
        this.errorState.set('Достигнут предел размера хранилища.');
        return false;
      }
      await this.repository.save(contents, this.lastSaved, importing);
      this.lastSaved = contents;
      this.current.set(state);
      this.phaseState.set('ready');
      return true;
    } catch {
      this.errorState.set('Не удалось сохранить данные. Ранее сохранённые данные доступны.');
      return false;
    } finally {
      this.busyState.set(false);
    }
  }
}
