import { ActivatedRouteSnapshot } from '@angular/router';

/** How wide a routed page may grow, declared on its route as `data: { width }`. */
export type PageWidth = 'wide' | 'narrow' | 'full';

/** Editors over wide tables use the whole width whatever their route says. */
const FULL_WIDTH_PREFIXES = [
  '/db-console',
  '/kv-console',
  '/doc-console',
  '/object-store-console',
  '/search-console',
  '/messaging-console',
];

/** The width the deepest route that names one asks for; `wide` when none does. */
export function pageWidth(root: ActivatedRouteSnapshot | null, url: string): PageWidth {
  if (FULL_WIDTH_PREFIXES.some((p) => url.startsWith(p))) return 'full';
  let width: PageWidth = 'wide';
  for (let r = root; r; r = r.firstChild) {
    const declared = r.data?.['width'];
    if (declared === 'wide' || declared === 'narrow' || declared === 'full') width = declared;
  }
  return width;
}

export const PAGE_WIDTH_CLASS: Record<PageWidth, string> = {
  wide: 'max-w-screen-2xl',
  narrow: 'max-w-5xl',
  full: 'max-w-none',
};

/** A page that takes the height of the screen and scrolls inside itself. */
export function fillsScreen(root: ActivatedRouteSnapshot | null): boolean {
  for (let r = root; r; r = r.firstChild) {
    if (r.data?.['fill'] === true) return true;
  }
  return false;
}

/** How the app on a phone draws this page: a screen of its own, or one of the dashboard's. */
export function phoneFrame(root: ActivatedRouteSnapshot | null): { own: boolean; tabs: boolean } {
  const frame = { own: false, tabs: true };
  for (let r = root; r; r = r.firstChild) {
    if (r.data?.['app'] === true) frame.own = true;
    if (r.data?.['tabs'] === false) frame.tabs = false;
  }
  return frame;
}

export function focusMode(root: ActivatedRouteSnapshot | null): boolean {
  for (let r = root; r; r = r.firstChild) {
    if (r.data?.['focus'] === true) return true;
  }
  return false;
}
