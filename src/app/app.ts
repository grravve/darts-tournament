import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toggleFullscreen } from '../infrastructure/platform/browser-actions';
import { AppStore } from './state/app-store';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  protected readonly store = inject(AppStore);
  protected readonly fullscreenError = signal<string | null>(null);

  protected async fullscreen(): Promise<void> {
    this.fullscreenError.set(null);
    try {
      await toggleFullscreen();
    } catch {
      this.fullscreenError.set('Полноэкранный режим недоступен.');
    }
  }
}
