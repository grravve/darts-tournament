import { Injectable, InjectionToken, inject, signal, computed } from '@angular/core';
import type {
  Density,
  UiPreferencesRepository,
} from '../../application/persistence/ui-preferences';

export const UI_PREFERENCES = new InjectionToken<UiPreferencesRepository>('ui-preferences');

@Injectable({ providedIn: 'root' })
export class AppStore {
  private readonly preferences = inject(UI_PREFERENCES);
  private readonly densityState = signal<Density>('touch');
  private readonly errorState = signal<string | null>(null);
  readonly density = this.densityState.asReadonly();
  readonly message = computed(
    () => this.errorState() ?? 'Выбранный масштаб применяется к элементам управления.',
  );

  constructor() {
    try {
      this.densityState.set(this.preferences.loadDensity());
    } catch {
      this.errorState.set('Не удалось загрузить сохранённый масштаб.');
    }
  }

  selectDensity(value: Density): void {
    try {
      this.preferences.saveDensity(value);
      this.densityState.set(value);
      this.errorState.set(null);
    } catch {
      this.errorState.set('Не удалось сохранить масштаб. Предыдущая настройка сохранена.');
    }
  }
}
