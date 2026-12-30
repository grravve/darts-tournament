import { Component, DestroyRef, inject, signal } from '@angular/core';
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

  private readonly compact = window.matchMedia('(max-width: 980px)');
  protected readonly sidebarOpen = signal(!this.compact.matches);

  constructor() {
    const resize = () => this.sidebarOpen.set(!this.compact.matches);
    this.compact.addEventListener('change', resize);
    inject(DestroyRef).onDestroy(() => this.compact.removeEventListener('change', resize));
  }

  protected onNavigate(): void {
    if (this.compact.matches) {
      this.sidebarOpen.set(false);
    }
  }

  protected async fullscreen(): Promise<void> {
    this.fullscreenError.set(null);
    try {
      await toggleFullscreen();
    } catch {
      this.fullscreenError.set('Полноэкранный режим недоступен.');
    }
  }
}
