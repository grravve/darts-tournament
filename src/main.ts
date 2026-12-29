import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

const base = document.querySelector('base');
if (base && window.location.protocol === 'file:') {
  // Hash navigation must retain the loaded file for reloads and the Electron IPC origin check.
  const entry = new URL(window.location.href);
  entry.hash = '';
  base.href = entry.href;
}

bootstrapApplication(App, appConfig).catch((error: unknown) => console.error(error));
