import { InjectionToken } from '@angular/core';

/** Leaves the page for another address; a token so tests stay on theirs. */
export const PAGE_NAVIGATOR = new InjectionToken<(url: string) => void>('PAGE_NAVIGATOR', {
  providedIn: 'root',
  factory: () => (url: string) => globalThis.window.location.assign(url),
});

/** Starts the page over, so nothing of who was using it before stays. */
export const PAGE_RELOAD = new InjectionToken<() => void>('PAGE_RELOAD', {
  providedIn: 'root',
  factory: () => () => globalThis.window.location.reload(),
});
