import { OperatorRunDto } from '../../core/api/model/operatorRunDto';
import { isGoingOn, percent, resultOf, stateOf, waitsForYou } from './operators.models';

const run = (over: object = {}): OperatorRunDto =>
  ({ id: 'r', status: 'done', looked: [], ...over }) as unknown as OperatorRunDto;

const request = (over: object = {}) => ({
  id: 'p',
  status: 'PENDING',
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  ...over,
});

describe('what an Operator looks like', () => {
  it('tells apart on watch, only when asked, looking and stopped', () => {
    const at = (over: object) =>
      stateOf({ working: false, watches: ['crash'], suspendedReason: null, ...over });
    expect(at({}).label).toBe('On watch');
    expect(at({ watches: [] }).label).toBe('When you ask');
    expect(at({ working: true }).tone).toBe('progress');
    expect(at({ working: true, suspendedReason: 'person' }).label).toBe('Paused');
    expect(at({ suspendedReason: 'key_revoked' }).tone).toBe('warning');
  });

  it('waits for a person only while the request can still be answered', () => {
    expect(waitsForYou(run({ status: 'asked', request: request() }))).toBeTrue();
    const late = run({ status: 'asked', request: request({ expiresAt: '2026-01-01T00:00:00Z' }) });
    expect(waitsForYou(late)).toBeFalse();
    expect(resultOf(late).label).toBe('Expired without an answer');
  });

  it('shows what Flui checked, not what the Operator concluded', () => {
    const shown = resultOf(
      run({
        status: 'asked',
        conclusion: { headline: 'Fixed', verdict: 'nothing_to_do' },
        request: request({
          status: 'CONSUMED',
          command: { id: 'c', status: 'FAILED', finished: true },
        }),
      }),
    );
    expect(shown.tone).toBe('error');
  });

  it('asks for a person when it gave up, and not when it was already over', () => {
    expect(resultOf(run({ status: 'skipped', reason: 'gave_up' })).tone).toBe('warning');
    expect(resultOf(run({ status: 'skipped', reason: 'over' })).tone).toBe('neutral');
    expect(resultOf(run({ status: 'failed', reason: 'something_new' })).label).toBe('Stopped');
  });

  it('is read again only while something can still change', () => {
    const asked = (command: object) =>
      run({ status: 'asked', request: request({ status: 'APPROVED', command }) });
    expect(isGoingOn(run({ status: 'queued' }))).toBeTrue();
    expect(isGoingOn(run())).toBeFalse();
    expect(isGoingOn(asked({ status: 'RUNNING', finished: false }))).toBeTrue();
    expect(isGoingOn(asked({ status: 'UNCERTAIN', finished: false }))).toBeFalse();
  });

  it('never draws a gauge past its end', () => {
    expect(percent(5, 20)).toBe(25);
    expect(percent(50, 20)).toBe(100);
    expect(percent(1, 0)).toBe(0);
  });
});
