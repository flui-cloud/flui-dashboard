import { HttpErrorResponse } from '@angular/common/http';

/** A temporary instance that goes too, with its data, when what holds it is deleted. */
export interface HeldInstance {
  readonly id: string;
  readonly name: string;
  readonly state: string;
}

/**
 * The instances a refusal names and a person may agree to lose. Those given up halfway come with what
 * they left, and no answer removes them.
 */
export function heldBy(error: unknown): HeldInstance[] {
  if (!(error instanceof HttpErrorResponse) || error.status !== 409) return [];
  const named = (error.error as { instances?: (HeldInstance & { remains?: unknown })[] } | null)
    ?.instances;
  if (!Array.isArray(named) || named.some((instance) => instance.remains)) return [];
  return named;
}
