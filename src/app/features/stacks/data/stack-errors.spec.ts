import { HttpErrorResponse } from '@angular/common/http';
import {
  STACKS_UNAVAILABLE,
  failedTitle,
  isGone,
  isWithoutStacks,
  stackErrorText,
} from './stack-errors';

const answer = (status: number, message?: unknown) =>
  new HttpErrorResponse({ status, error: message === undefined ? null : { message } });

describe('what a person reads when a stack is refused', () => {
  it('tells an API without stacks from a stack that is gone', () => {
    const old = answer(404, 'Cannot GET /api/v1/projects/p1/stacks');
    const gone = answer(404, 'Stack not found in this project');
    expect(isWithoutStacks(old)).toBeTrue();
    expect(isGone(old)).toBeFalse();
    expect(isWithoutStacks(gone)).toBeFalse();
    expect(isGone(gone)).toBeTrue();
    expect(stackErrorText(old)).toBe(STACKS_UNAVAILABLE);
  });

  it('repeats the words of a conflict', () => {
    const said = 'This project already has a stack called "Shop". Choose another name.';
    expect(stackErrorText(answer(409, said))).toBe(said);
  });

  it('says that nothing was done only when Flui answered', () => {
    const refused = 'The stack was not changed';
    for (const status of [0, 502, 503, 504]) {
      expect(failedTitle(answer(status), refused)).toBe('Flui did not answer');
      expect(stackErrorText(answer(status))).toContain('It may have been done');
    }
    const said = 'GitHub does not answer.';
    expect(failedTitle(answer(503, said), refused)).toBe(refused);
    expect(stackErrorText(answer(503, said))).toBe(said);
  });

  it('names the application that may not be changed, by the name the person sees', () => {
    const refused = answer(403, "Not allowed to app:write on application 'shop-api'");
    expect(stackErrorText(refused, { doing: 'compose' })).toBe(
      'You may not change shop-api. Take it out and save again.',
    );
    expect(stackErrorText(refused, { doing: 'compose', nameOf: () => 'Shop API' })).toBe(
      'You may not change Shop API. Take it out and save again.',
    );
    expect(stackErrorText(refused)).toBe('You may not change shop-api, which is in this stack.');
  });

  it('tells being refused a look from being refused a change', () => {
    const refused = answer(403, 'Forbidden resource');
    expect(stackErrorText(refused, { doing: 'read' })).toBe('You may not see this stack.');
    expect(stackErrorText(refused)).toBe('You do not have permission to change this stack.');
  });

  it('never shows a status or a raw error', () => {
    for (const error of [answer(0), answer(403), answer(500), new Error('x is undefined')]) {
      expect(stackErrorText(error)).not.toMatch(/\d{3}|undefined/);
    }
  });
});
