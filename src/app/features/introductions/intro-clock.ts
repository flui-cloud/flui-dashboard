import { DestroyRef, Injectable, NgZone, computed, effect, inject, signal } from '@angular/core';

export const STEP_MS = 7_000;
const STEPS = 3;

/** Turns the steps of one introduction. */
@Injectable()
export class IntroClock {
  private readonly calm = signal(false);
  private readonly chosen = signal(false);
  private readonly held = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly step = signal(0);
  /** Everything stands still. Less motion is what the person's device asked for. */
  readonly paused = computed(() => this.held() || this.calm());
  readonly turning = computed(() => !this.paused() && !this.chosen());

  constructor() {
    const zone = inject(NgZone);
    const asked = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
    const listen = () => this.calm.set(asked.matches);
    asked.addEventListener('change', listen);
    listen();
    effect(() => {
      this.step();
      clearTimeout(this.timer);
      if (!this.turning()) return;
      // A timer that never ends would keep whoever waits for the page to settle waiting for ever.
      zone.runOutsideAngular(() => {
        this.timer = setTimeout(() => this.step.update((n) => (n + 1) % STEPS), STEP_MS);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      asked.removeEventListener('change', listen);
    });
  }

  /** Whoever picked a step is reading it: the steps stop turning, the picture plays. */
  choose(step: number): void {
    this.chosen.set(true);
    this.held.set(false);
    this.step.set(step);
  }

  /** Pressing Play is asking for motion, also where the device asked for less. */
  toggle(): void {
    const still = this.paused();
    this.held.set(!still);
    if (!still) return;
    this.calm.set(false);
    this.chosen.set(false);
  }
}
