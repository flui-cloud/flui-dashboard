import { HttpErrorResponse } from '@angular/common/http';
import {
  NOT_REACHED,
  failedTitle,
  hasCode,
  isUnanswered,
  isWithoutStacks,
  refusalText,
  stackErrorText,
} from './stack-errors';

export type CopyAct = 'read' | 'create' | 'change' | 'remove' | 'abandon' | 'copy-data';

const NOT_ALLOWED: Record<CopyAct, string> = {
  read: 'You may not see this.',
  create: 'You may not create applications there.',
  change: 'You may not change this.',
  remove: 'You may not remove this.',
  abandon: 'Only an administrator can do this.',
  'copy-data': 'You may not copy the data of the original.',
};

/** What went wrong with a copy of a stack, in one sentence. The API words its own conflicts. */
export function copyErrorText(error: unknown, doing: CopyAct): string {
  if (error instanceof HttpErrorResponse) {
    if (isWithoutStacks(error)) {
      return doing === 'copy-data'
        ? 'This Flui installation cannot copy the data of a stack yet. Update Flui to use this.'
        : 'This Flui installation cannot copy stacks yet. Update Flui to use this.';
    }
    if (error.status === 403) {
      return doing === 'copy-data' ? refusalText(error, NOT_ALLOWED[doing]) : NOT_ALLOWED[doing];
    }
    if (error.status === 404) return 'It is no longer there. Reload the page.';
  }
  return stackErrorText(error, { doing: doing === 'read' ? 'read' : 'change' });
}

/** The API says why somebody may not have one. */
export const addressKeysErrorText = (error: unknown): string =>
  error instanceof HttpErrorResponse && error.status === 403
    ? refusalText(error, NOT_ALLOWED.read)
    : copyErrorText(error, 'read');

/** Of a plan, which changes nothing: asking again is all there is to do. */
export const planErrorText = (error: unknown, doing: CopyAct): string =>
  isUnanswered(error) ? NOT_REACHED : copyErrorText(error, doing);

export interface Problem {
  readonly title: string;
  readonly text: string;
}

export const problemOf = (error: unknown, doing: CopyAct, refused: string): Problem => ({
  title: failedTitle(error, refused),
  text: copyErrorText(error, doing),
});

/** Something is no longer as the plan said, so there is another one to look at. */
export const isOutdated = (error: unknown): boolean =>
  error instanceof HttpErrorResponse && error.status === 409;

export const isNameTaken = (error: unknown): boolean => hasCode(error, 'STACK_NAME_TAKEN');

/** Trying again would run what failed, while its correction waits. */
export const isNewerCommit = (error: unknown): boolean =>
  hasCode(error, 'STACK_INSTANCE_NEWER_COMMIT');
