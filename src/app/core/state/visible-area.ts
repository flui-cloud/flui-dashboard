import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** The part of the page a person sees: a keyboard over it makes it shorter. */
export function visibleArea(): Signal<{ height: number; top: number }> {
  const viewport = globalThis.visualViewport;
  const now = () => ({
    height: viewport?.height ?? globalThis.innerHeight,
    top: viewport?.offsetTop ?? 0,
  });
  const area = signal(now());
  const measure = () => area.set(now());
  viewport?.addEventListener('resize', measure);
  viewport?.addEventListener('scroll', measure);
  inject(DestroyRef).onDestroy(() => {
    viewport?.removeEventListener('resize', measure);
    viewport?.removeEventListener('scroll', measure);
  });
  return area.asReadonly();
}
