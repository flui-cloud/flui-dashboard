import { HttpErrorResponse } from '@angular/common/http';

/** What the API answered, in its own words when it gave any. */
export function refusal(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Flui did not answer. Try again.';
    const said = error.error?.message;
    if (Array.isArray(said)) return said.join('. ');
    if (typeof said === 'string' && said) return said;
    if (error.status === 403) return 'This account may not do it.';
  }
  return 'It did not work. Try again.';
}
