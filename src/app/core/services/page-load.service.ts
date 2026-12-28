import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { PAGE_NAVIGATOR } from '../utils/page-navigator';

const LAST_TRY_KEY = 'flui.page-load.last';
const ONE_TRY_EVERY_MS = 30_000;

export interface PageNotLoaded {
  url: string;
  /** Nothing else is on screen, so there is no work to lose by opening it later. */
  blank: boolean;
}

/**
 * A page is fetched when it is opened. When that fails, because the network
 * went or a new release replaced the file, only loading the address afresh
 * helps: some browsers remember the failure and never ask for the file again.
 */
@Injectable({ providedIn: 'root' })
export class PageLoadService implements OnDestroy {
  private readonly router = inject(Router);
  private readonly open = inject(PAGE_NAVIGATOR);
  private readonly _missing = signal<PageNotLoaded | null>(null);
  readonly missing = this._missing.asReadonly();

  private readonly onOnline = () => {
    if (this._missing()?.blank) this.tryAgain();
  };
  private readonly arrived = this.router.events.subscribe((e) => {
    if (e instanceof NavigationEnd) this._missing.set(null);
  });

  constructor() {
    globalThis.addEventListener('online', this.onOnline);
  }

  failed(e: NavigationError): void {
    if (!isMissingFile(e.error)) return;
    this._missing.set({ url: e.url, blank: !this.router.navigated });
    if (navigator.onLine && !triedJustNow(e.url)) this.tryAgain();
  }

  tryAgain(): void {
    const url = this._missing()?.url;
    if (!url) return;
    sessionStorage.setItem(LAST_TRY_KEY, JSON.stringify({ url, at: Date.now() }));
    this.open(url);
  }

  ngOnDestroy(): void {
    this.arrived.unsubscribe();
    globalThis.removeEventListener('online', this.onOnline);
  }
}

/** Each browser words it differently, and none gives it a type of its own. */
export function isMissingFile(error: unknown): boolean {
  const message = (error as { message?: unknown } | null)?.message;
  return (
    typeof message === 'string' &&
    /dynamically imported module|importing a module script failed|loading chunk/i.test(message)
  );
}

function triedJustNow(url: string): boolean {
  try {
    const last = JSON.parse(sessionStorage.getItem(LAST_TRY_KEY) ?? 'null') as {
      url: string;
      at: number;
    } | null;
    return last?.url === url && Date.now() - last.at < ONE_TRY_EVERY_MS;
  } catch {
    return false;
  }
}
