import { Component, inject } from '@angular/core';
import { DENSITIES } from '../../../application/persistence/ui-preferences';
import type { Density } from '../../../application/persistence/ui-preferences';
import { AppStore } from '../../state/app-store';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings {
  protected readonly store = inject(AppStore);
  protected readonly densities = DENSITIES;
  protected readonly labels: Readonly<Record<Density, string>> = {
    standard: 'Стандартный',
    touch: 'Сенсорный',
    large: 'Крупный',
  };
}
