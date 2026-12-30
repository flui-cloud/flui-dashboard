import { HttpErrorResponse } from '@angular/common/http';

/** Which data an application has after a switch of its volume that did not go as asked. */
export type SwapEnd = 'not-switched' | 'restored-in-use' | 'unfinished' | 'unknown';

export interface SwapFailure {
  readonly end: SwapEnd;
  /** What the server said of it. Null when it did not answer. */
  readonly message: string | null;
}

const ENDS: Partial<Record<string, SwapEnd>> = {
  RESTORED_DATA_IN_USE: 'restored-in-use',
  VOLUME_SWAP_UNFINISHED: 'unfinished',
};

export function swapFailureOf(error: unknown): SwapFailure {
  const { status = 0, error: body } =
    error instanceof HttpErrorResponse ? error : ({} as Partial<HttpErrorResponse>);
  const isRefused = status >= 400 && status < 500;
  return {
    end: ENDS[body?.code] ?? (isRefused ? 'not-switched' : 'unknown'),
    message: typeof body?.message === 'string' ? body.message : null,
  };
}
