import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { openPages } from '../state/when-back';
import { AuthService, SignInState } from './auth.service';
import { SessionOverService } from './session-over.service';

/** Long enough for things to have changed while nobody was looking. */
export const AWAY_MS = 30_000;
/** Long enough to doubt a page that has no way of reading itself again. */
export const OLD_MS = 5 * 60_000;
const ANSWER_WITHIN_MS = 8000;
const TRY_AGAIN_MS = 10_000;

/**
 * A phone puts a page to sleep and gives it back as it was. Before anybody acts
 * on what it shows, the page asks who is signed in and reads again; when Flui
 * does not answer, it says how old what is on screen is. Nothing a person
 * pressed meanwhile is kept to be sent later.
 */
@Injectable({ providedIn: 'root' })
export class FreshnessService implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly over = inject(SessionOverService);

  private hiddenSince: number | null = null;
  private round = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly _offline = signal(navigator.onLine === false);
  private readonly _asOf = signal<Date | null>(null);
  private readonly _old = signal<Date | null>(null);
  private readonly _checking = signal(false);

  readonly offline = this._offline.asReadonly();
  /** Back after being away: what is on screen is not to be acted on yet. */
  readonly checking = this._checking.asReadonly();
  /** Since when Flui has not answered; null while it does. */
  readonly asOf = this._asOf.asReadonly();
  /** When the page was read, if it is old and only loading it afresh reads it again. */
  readonly old = this._old.asReadonly();
  readonly stale = computed(() => this._asOf() !== null);

  private readonly onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      this.hiddenSince = Date.now();
      return;
    }
    const since = this.hiddenSince;
    this.hiddenSince = null;
    if (since !== null && Date.now() - since >= AWAY_MS) void this.back(new Date(since));
  };
  private readonly onOffline = () => {
    this._offline.set(true);
    if (this.auth.isUserAuthenticated()) this._asOf.update((at) => at ?? new Date());
  };
  private readonly onOnline = () => {
    this._offline.set(false);
    void this.back(this._asOf() ?? new Date());
  };
  private readonly moved = inject(Router).events.subscribe((e) => {
    if (e instanceof NavigationEnd) this._old.set(null);
  });

  constructor() {
    document.addEventListener('visibilitychange', this.onVisibility);
    globalThis.addEventListener('offline', this.onOffline);
    globalThis.addEventListener('online', this.onOnline);
  }

  /** A call got no answer. One is no proof: Flui is asked again before anything is said. */
  unreached(): void {
    this.tryLater(1000);
  }

  tryAgain(): Promise<void> {
    return this.look(this._asOf() ?? new Date());
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
    this.moved.unsubscribe();
    document.removeEventListener('visibilitychange', this.onVisibility);
    globalThis.removeEventListener('offline', this.onOffline);
    globalThis.removeEventListener('online', this.onOnline);
  }

  private async back(from: Date): Promise<void> {
    this._checking.set(true);
    try {
      await this.look(from);
    } finally {
      this._checking.set(false);
    }
    const unread = !openPages.size && !this.stale();
    if (unread && Date.now() - from.getTime() >= OLD_MS) this._old.set(from);
  }

  private async look(from: Date): Promise<void> {
    if (!this.auth.isUserAuthenticated()) return;
    const round = ++this.round;
    const state = await soon<SignInState>(this.over.confirm(), 'unknown');
    if (round !== this.round) return;
    if (state === 'unknown') {
      this._asOf.set(from);
      this.tryLater(TRY_AGAIN_MS);
      return;
    }
    if (state === 'in') await soon(Promise.allSettled([...openPages].map(async (f) => f())), []);
    if (round === this.round) this._asOf.set(null);
  }

  private tryLater(ms: number): void {
    if (this.timer || this._offline()) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this._offline()) void this.tryAgain();
    }, ms);
  }
}

function soon<T>(answer: Promise<T>, otherwise: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(otherwise), ANSWER_WITHIN_MS);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}
