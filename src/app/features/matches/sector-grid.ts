import { Component, type OnDestroy, input, output, signal } from '@angular/core';
import type { Dart } from '../../../domain/games/dart';

type Factor = 2 | 3;
type NumberDart = Extract<Dart, { kind: 'number' }>;

const HOLD_DELAY = 220;
const MOVE_TOLERANCE = 12;
const CHOICE_DISTANCE = 18;
const PICKER_RADIUS = 28;
const PICKER_OFFSET = 34;

interface Press {
  readonly pointerId: number;
  readonly sector: number;
  readonly button: HTMLButtonElement;
  readonly grid: HTMLElement;
  readonly x: number;
  readonly y: number;
  readonly timer: ReturnType<typeof setTimeout>;
}

@Component({
  selector: 'app-sector-grid',
  templateUrl: './sector-grid.html',
  styleUrl: './sector-grid.scss',
  host: {
    '(window:blur)': 'cancel()',
    '(window:keydown.escape)': 'cancel()',
  },
})
export class SectorGrid implements OnDestroy {
  readonly touchMode = input.required<boolean>();
  readonly disabled = input.required<boolean>();
  readonly multiplier = input.required<NumberDart['multiplier']>();
  readonly dart = output<NumberDart>();

  protected readonly sectors = Array.from({ length: 20 }, (_, index) => index + 1);
  protected readonly picker = signal<{
    readonly sector: number;
    readonly left: number;
    readonly top: number;
    readonly choice: Factor | null;
  } | null>(null);
  private press: Press | null = null;

  protected start(
    event: PointerEvent,
    sector: number,
    button: HTMLButtonElement,
    grid: HTMLElement,
  ): void {
    if (
      !this.touchMode() ||
      this.disabled() ||
      !event.isPrimary ||
      event.button !== 0 ||
      this.press
    )
      return;

    button.setPointerCapture(event.pointerId);
    const timer = setTimeout(() => {
      if (this.disabled() || !this.touchMode()) {
        this.cancel();
        return;
      }
      const origin = button.getBoundingClientRect();
      const bounds = grid.getBoundingClientRect();
      const center = origin.left + origin.width / 2;
      // The picker is 124 px wide. Keep both circles on screen for edge sectors.
      const left = Math.max(70, Math.min(center, document.documentElement.clientWidth - 70));
      this.picker.set({
        sector,
        left: left - bounds.left,
        top: origin.top - bounds.top,
        choice: null,
      });
    }, HOLD_DELAY);

    this.press = {
      pointerId: event.pointerId,
      sector,
      button,
      grid,
      x: event.clientX,
      y: event.clientY,
      timer,
    };
  }

  protected move(event: PointerEvent): void {
    const press = this.press;
    if (!press || event.pointerId !== press.pointerId) return;
    if (!this.picker()) {
      if (this.distance(event, press) > MOVE_TOLERANCE) this.cancel();
      return;
    }
    const choice = this.choose(event, press);
    this.picker.update((picker) => picker && { ...picker, choice });
  }

  protected finish(event: PointerEvent): void {
    const press = this.press;
    if (!press || event.pointerId !== press.pointerId) return;
    const factor = this.picker() ? this.choose(event, press) : this.tapFactor(event, press);

    this.cancel();
    if (factor && this.touchMode() && !this.disabled()) this.record(press.sector, factor);
  }

  protected suppressHoldMenu(event: MouseEvent): void {
    if (this.press) event.preventDefault();
  }

  protected cancelPointer(event: PointerEvent): void {
    if (event.pointerId === this.press?.pointerId) this.cancel();
  }

  protected cancel(): void {
    const press = this.press;
    if (!press) return;
    this.press = null;
    clearTimeout(press.timer);
    this.picker.set(null);
    if (press.button.hasPointerCapture(press.pointerId)) {
      press.button.releasePointerCapture(press.pointerId);
    }
  }

  protected click(event: MouseEvent, sector: number): void {
    // In touch mode pointer gestures commit on release. Keyboard and AT still use click.
    if (!this.disabled() && (!this.touchMode() || event.detail === 0)) {
      this.record(sector, this.multiplier());
    }
  }

  ngOnDestroy(): void {
    this.cancel();
  }

  private tapFactor(event: PointerEvent, press: Press): NumberDart['multiplier'] | null {
    const { left, right, top, bottom } = press.button.getBoundingClientRect();
    const { clientX, clientY } = event;
    if (clientX < left || clientX > right || clientY < top || clientY > bottom) return null;
    return this.distance(event, press) <= MOVE_TOLERANCE ? this.multiplier() : null;
  }

  private distance(event: PointerEvent, press: Press): number {
    return Math.hypot(event.clientX - press.x, event.clientY - press.y);
  }

  private choose(event: PointerEvent, press: Press): Factor | null {
    const picker = this.picker();
    if (picker && this.distance(event, press) >= CHOICE_DISTANCE) {
      const bounds = press.grid.getBoundingClientRect();
      const x = event.clientX - bounds.left - picker.left;
      // The circles overlap the sector's top edge by 10 px.
      const y = event.clientY - bounds.top - picker.top + PICKER_RADIUS - 10;
      if (Math.hypot(x + PICKER_OFFSET, y) <= PICKER_RADIUS) return 2;
      if (Math.hypot(x - PICKER_OFFSET, y) <= PICKER_RADIUS) return 3;
    }
    const x = event.clientX - press.x;
    const y = event.clientY - press.y;
    if (Math.abs(x) < CHOICE_DISTANCE || Math.abs(x) > 144 || y < -148 || y > 48) return null;
    return x < 0 ? 2 : 3;
  }

  private record(sector: number, multiplier: NumberDart['multiplier']): void {
    this.dart.emit({ kind: 'number', sector, multiplier });
  }
}
