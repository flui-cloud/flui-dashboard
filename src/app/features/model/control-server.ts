import { HttpErrorResponse } from '@angular/common/http';

/** Something that keeps its data on one server had only the server that runs Flui to go to. */
export const NO_WORKER_CODE = 'NO_WORKER_FOR_DEDICATED_APP';

export const refusedForNoWorker = (error: unknown): boolean =>
  error instanceof HttpErrorResponse && error.error?.code === NO_WORKER_CODE;
