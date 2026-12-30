import { HttpErrorResponse } from '@angular/common/http';
import { isUnknownAddress } from '../../../core/state/http-error';

export const STACKS_UNAVAILABLE =
  'This Flui installation does not have stacks yet. Update Flui to use them.';

/** An API from before stacks: the address itself is unknown to it, not the stack. */
export const isWithoutStacks = isUnknownAddress;

export function isGone(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404 && !isWithoutStacks(error);
}

/** One sentence for a person. The API words a conflict itself: a name taken, an application elsewhere. */
export interface StackAttempt {
  doing?: 'read' | 'change' | 'compose' | 'export' | 'import';
  /** The name on screen of an application the API calls by its slug. */
  nameOf?: (slug: string) => string | undefined;
}

export function stackErrorText(
  error: unknown,
  { doing = 'change', nameOf }: StackAttempt = {},
): string {
  if (!(error instanceof HttpErrorResponse)) return 'Something went wrong. Try again.';
  if (isWithoutStacks(error)) return STACKS_UNAVAILABLE;
  if (doing === 'import' && isUnanswered(error)) return IMPORT_UNANSWERED;
  if ((doing === 'change' || doing === 'compose') && isUnanswered(error)) return CHANGE_UNANSWERED;
  if (error.status === 0) return NOT_REACHED;
  const said = (error.error as { message?: unknown } | null)?.message;
  if (error.status === 403) return forbiddenText(error, said, { doing, nameOf });
  if (error.status === 404 && doing === 'import') {
    return 'This project is no longer here. Choose another one.';
  }
  if (error.status === 404) {
    return 'The stack or one of its applications is no longer in this project. Reload and try again.';
  }
  if (typeof said === 'string' && said.trim()) return said.trim();
  if (Array.isArray(said) && said.length) return said.map(String).join(' ');
  return 'Something went wrong on the server. Try again in a moment.';
}

function forbiddenText(
  error: HttpErrorResponse,
  said: unknown,
  { doing, nameOf }: StackAttempt,
): string {
  if (doing === 'read') return 'You may not see this stack.';
  if (doing === 'export' || doing === 'import') return refusalText(error, NOT_ALLOWED[doing]);
  const slug = typeof said === 'string' ? /application '([^']+)'/.exec(said)?.[1] : undefined;
  if (!slug) return 'You do not have permission to change this stack.';
  const name = nameOf?.(slug) ?? slug;
  return doing === 'compose'
    ? `You may not change ${name}. Take it out and save again.`
    : `You may not change ${name}, which is in this stack.`;
}

export const hasCode = (error: unknown, code: string): boolean =>
  error instanceof HttpErrorResponse && (error.error as { code?: unknown } | null)?.code === code;

const UNANSWERED = new Set([0, 502, 503, 504]);
/**
 * An answer that never came says nothing about the work, which may go on or be done.
 * One of these with words in it is from Flui itself, and says what happened.
 */
export const isUnanswered = (error: unknown): boolean =>
  error instanceof HttpErrorResponse &&
  UNANSWERED.has(error.status) &&
  !(error.error as { message?: unknown } | null)?.message;
/** Over what went wrong: that something was not done is only known once Flui said so. */
export const failedTitle = (error: unknown, refused: string): string =>
  isUnanswered(error) ? 'Flui did not answer' : refused;

export const NOT_REACHED = 'Flui could not be reached. Check the connection and try again.';
const CHANGE_UNANSWERED =
  'It may have been done, or still be going on. Look at how things are now before you try again.';
const IMPORT_UNANSWERED =
  'Flui did not answer in time, and may still be working. Check the file again in a few minutes to see what is there.';

const NOT_ALLOWED = {
  export: 'You cannot export this stack.',
  import: 'You may not create applications in this project. Choose another one.',
};

/** Some refusals say what to do; the ones that only name a permission are said in plain words. */
export function refusalText({ error }: HttpErrorResponse, otherwise: string): string {
  const said = (error as { message?: unknown } | null)?.message;
  const plain =
    typeof said === 'string' && !!said.trim() && !/\b\w+:\w+\b|^Not allowed|^Forbidden/.test(said);
  return plain ? said : otherwise;
}
