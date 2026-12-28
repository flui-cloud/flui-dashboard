import { DestroyRef, inject } from '@angular/core';

export type LookAgain = () => unknown;

/** How each open page reads again what it shows, once somebody is back in front of it. */
export const openPages = new Set<LookAgain>();

export function whenBack(look: LookAgain, page = inject(DestroyRef)): void {
  openPages.add(look);
  page.onDestroy(() => openPages.delete(look));
}
