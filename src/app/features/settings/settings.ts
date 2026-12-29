import { Component, inject, signal } from '@angular/core';
import { DENSITIES } from '../../../application/persistence/ui-preferences';
import type { Density } from '../../../application/persistence/ui-preferences';
import { MAX_BACKUP_BYTES } from '../../../infrastructure/persistence/state-envelope';
import { decodeState } from '../../../infrastructure/persistence/state-json';
import { exportData } from '../../../infrastructure/platform/browser-actions';
import { commandMessage } from '../../state/command-messages';
import { AppStore } from '../../state/app-store';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings {
  protected readonly store = inject(AppStore);
  protected readonly densities = DENSITIES;
  protected readonly feedback = signal<string | null>(null);
  protected readonly importError = signal<string | null>(null);
  protected readonly selected = signal<{
    readonly filename: string;
    readonly contents: string;
  } | null>(null);
  protected readonly labels: Readonly<Record<Density, string>> = {
    standard: 'Стандартный',
    touch: 'Сенсорный',
    large: 'Крупный',
  };

  protected async download(): Promise<void> {
    this.importError.set(null);
    this.feedback.set(null);
    try {
      if (await exportData(this.store.exportContents()))
        this.feedback.set('Копия данных сохранена.');
    } catch {
      this.importError.set('Не удалось сохранить файл.');
    }
  }

  protected async selectFile(input: HTMLInputElement, dialog: HTMLDialogElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.importError.set(null);
    this.feedback.set(null);
    if (file.size > MAX_BACKUP_BYTES) {
      this.importError.set(commandMessage('FILE_TOO_LARGE'));
      return;
    }
    try {
      const contents = await file.text();
      const decoded = decodeState(contents);
      if (!decoded.success) {
        this.importError.set(commandMessage(decoded.error));
        return;
      }
      this.selected.set({ filename: file.name, contents });
      dialog.showModal();
    } catch {
      this.importError.set('Не удалось прочитать файл.');
    }
  }

  protected async importFile(dialog: HTMLDialogElement): Promise<void> {
    const data = this.selected();
    if (data && (await this.store.importContents(data.contents))) {
      dialog.close();
      this.feedback.set('Данные восстановлены из файла.');
    }
  }
}
