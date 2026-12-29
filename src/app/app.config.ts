import type { ApplicationConfig } from '@angular/core';
import { provideRouter, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { UI_PREFERENCES } from './state/app-store';
import { BrowserUiPreferences } from '../infrastructure/persistence/browser-ui-preferences';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withHashLocation()),
    { provide: UI_PREFERENCES, useClass: BrowserUiPreferences },
  ],
};
