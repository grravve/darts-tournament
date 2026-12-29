export const DENSITIES = ['standard', 'touch', 'large'] as const;
export type Density = (typeof DENSITIES)[number];

export interface UiPreferencesRepository {
  loadDensity(): Density;
  saveDensity(density: Density): void;
}
