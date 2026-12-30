import { DestroyRef, inject } from '@angular/core';
import { poll } from '../../../core/state';

const EVERY = 5_000;

/** Reads again every few seconds, only while something is on its way. */
export function whileMoving(moving: () => boolean, read: () => void): void {
  poll(() => moving() && read(), EVERY, { destroyRef: inject(DestroyRef) });
}
