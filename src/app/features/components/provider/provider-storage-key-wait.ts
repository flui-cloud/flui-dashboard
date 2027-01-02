import { HttpErrorResponse } from '@angular/common/http';

const NOT_ACCEPTED_YET = 'STORAGE_KEY_NOT_ACCEPTED_YET';
const ASK_AGAIN_MS = 10_000;

export interface KeyWait {
  /** How long the provider can take to accept a key just made. */
  seconds: number;
  waiting: () => void;
  stopped: () => boolean;
}

/** Sends a new key again while the provider does not know it yet. Null once stopped. */
export async function untilAccepted<T>(
  send: () => Promise<T>,
  { seconds, waiting, stopped }: KeyWait,
): Promise<T | null> {
  const until = Date.now() + seconds * 1000;
  for (;;) {
    try {
      return await send();
    } catch (error) {
      if (stopped()) return null;
      if (!notAcceptedYet(error) || Date.now() >= until) throw error;
    }
    waiting();
    await new Promise((resolve) => setTimeout(resolve, ASK_AGAIN_MS));
    if (stopped()) return null;
  }
}

function notAcceptedYet(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    (error.error as { code?: unknown } | null)?.code === NOT_ACCEPTED_YET
  );
}
