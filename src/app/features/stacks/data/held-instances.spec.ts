import { HttpErrorResponse } from '@angular/common/http';
import { heldBy } from './held-instances';

const refusal = (status: number, error: unknown) => new HttpErrorResponse({ status, error });
const held = { id: 'i1', name: 'Shop (a1)', state: 'ready' };

describe('the instances a refusal names', () => {
  it('are those a person may agree to lose', () => {
    expect(heldBy(refusal(409, { instances: [held] }))).toEqual([held]);
  });

  it('are none when the refusal is about something else', () => {
    expect(heldBy(refusal(409, { code: 'PROJECT_NOT_EMPTY' }))).toEqual([]);
    expect(heldBy(refusal(503, { instances: [held] }))).toEqual([]);
    expect(heldBy(new Error('x'))).toEqual([]);
  });

  it('cannot be agreed to when one was given up and left something', () => {
    expect(heldBy(refusal(409, { instances: [held, { ...held, remains: [] }] }))).toEqual([]);
  });
});
