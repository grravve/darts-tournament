import type { ApplicationConfig } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { APP_STATE_REPOSITORY, UI_PREFERENCES } from './state/app-store';
import { BrowserUiPreferences } from '../infrastructure/persistence/browser-ui-preferences';
import { createStateRepository } from '../infrastructure/persistence/state-repository';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withHashLocation(), withComponentInputBinding()),
    { provide: UI_PREFERENCES, useClass: BrowserUiPreferences },
    { provide: APP_STATE_REPOSITORY, useFactory: createStateRepository },
  ],
};
