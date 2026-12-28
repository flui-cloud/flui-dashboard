import { Injectable, OnDestroy, computed, signal } from '@angular/core';
import { storedSignal } from '../state/stored-signal';

/** A phone held sideways is wide, and still a phone. */
export const PHONE =
  '(max-width: 720px), (pointer: coarse) and (orientation: landscape) and (max-width: 960px) and (max-height: 500px)';

/**
 * One dashboard, two frames around it. A narrow screen gets the phone frame by
 * itself; asking for the full one is remembered on this device and keeps the
 * page that is open, since only the frame changes.
 */
@Injectable({ providedIn: 'root' })
export class LayoutService implements OnDestroy {
  private readonly query = globalThis.matchMedia(PHONE);
  private readonly _narrow = signal(this.query.matches);
  private readonly full = storedSignal('full-dashboard', false);
  private readonly onChange = (e: MediaQueryListEvent) => this._narrow.set(e.matches);

  readonly narrow = this._narrow.asReadonly();
  readonly phone = computed(() => this._narrow() && !this.full());

  /** A tablet is as wide as a computer, and the app goes on it all the same. */
  readonly inHand = computed(
    () => this._narrow() || globalThis.matchMedia('(pointer: coarse)').matches,
  );

  constructor() {
    this.query.addEventListener('change', this.onChange);
  }

  toggle(): void {
    this.full.update((full) => !full);
  }

  ngOnDestroy(): void {
    this.query.removeEventListener('change', this.onChange);
  }
}
