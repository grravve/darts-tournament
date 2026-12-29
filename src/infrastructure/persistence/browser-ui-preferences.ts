import { DENSITIES } from '../../application/persistence/ui-preferences';
import type {
  Density,
  UiPreferencesRepository,
} from '../../application/persistence/ui-preferences';

const KEY = 'darts.ui-density';

export class BrowserUiPreferences implements UiPreferencesRepository {
  loadDensity(): Density {
    const saved = globalThis.localStorage.getItem(KEY);
    return DENSITIES.find((value) => saved === value) ?? 'touch';
  }

  saveDensity(density: Density): void {
    globalThis.localStorage.setItem(KEY, density);
  }
}
