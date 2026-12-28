import { DestroyRef, Injectable, inject, signal } from '@angular/core';

const LOOK_EVERY_MS = 30 * 60_000;
const SCRIPT = /main-[\w-]{8}\.js/;

/**
 * A page can stay open across an update of Flui. It says so, and never reloads
 * by itself: what a person is writing is theirs.
 */
@Injectable({ providedIn: 'root' })
export class NewVersionService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly _ready = signal(false);
  private readonly _refused = signal(false);

  /** The server has a newer dashboard than this page. */
  readonly ready = this._ready.asReadonly();
  /** Flui no longer accepts changes from this page. */
  readonly refused = this._refused.asReadonly();

  start(running = scriptOf(document.documentElement.innerHTML)): void {
    if (!running) return;
    const look = () => {
      if (document.visibilityState === 'visible' && !this._ready()) void this.look(running);
    };
    const timer = setInterval(look, LOOK_EVERY_MS);
    document.addEventListener('visibilitychange', look);
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    });
  }

  refuse(): void {
    this._refused.set(true);
  }

  async look(running: string): Promise<void> {
    try {
      const answer = await fetch('/index.html', { cache: 'no-store' });
      const latest = answer.ok ? scriptOf(await answer.text()) : null;
      if (latest && latest !== running) this._ready.set(true);
    } catch {
      // No answer says nothing about versions.
    }
  }
}

const scriptOf = (page: string): string | null => SCRIPT.exec(page)?.[0] ?? null;
