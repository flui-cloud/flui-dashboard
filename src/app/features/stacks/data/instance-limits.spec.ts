import { HttpErrorResponse } from '@angular/common/http';
import { LIMITS, testSettings } from '../testing/copy-fixture';
import {
  HOW_MANY,
  HOW_MUCH,
  LimitTexts,
  knownTo,
  limitProblem,
  limitsErrorText,
  limitsFrom,
  projectLimitsFrom,
  sameLimits,
  textsOf,
} from './instance-limits';

const [CPU] = HOW_MUCH;

describe('the limits as a person writes them', () => {
  it('says what is wrong with one, in its own unit', () => {
    const range = { min: 100, max: 4000 };
    expect(limitProblem('9', CPU, range)).toBe('At most 4.');
    expect(limitProblem('0.05', CPU, range)).toBe('At least 0.1.');
    expect(limitProblem('many', CPU, range)).toBe('Write a number.');
    expect(limitProblem('2', CPU, range)).toBeNull();
    expect(limitProblem('', CPU, range)).toBe('Write a number.');
    expect(limitProblem('', CPU, range, true)).toBeNull();
  });

  it('of a project are only those written, and none follows the installation', () => {
    const empty = textsOf({});
    expect(projectLimitsFrom(empty, { diskMustHold: false })).toBeNull();
    const texts: LimitTexts = { ...empty, cpuMillicores: '2', perStack: '0', perInstallation: '7' };
    expect(projectLimitsFrom(texts, { diskMustHold: true, openAddresses: true })).toEqual({
      perStack: 0,
      cpuMillicores: 2000,
      diskMustHold: true,
    });
  });

  it('leaves out one that an older API does not know', () => {
    const { sleepAfterHours, ...ranges } = testSettings().ranges;
    const older: Partial<typeof LIMITS> = { ...LIMITS };
    delete older.sleepAfterHours;
    delete older.openAddresses;
    expect(sleepAfterHours.max).toBe(336);
    const fields = knownTo([...HOW_MANY, ...HOW_MUCH], { ranges: ranges as never });
    expect(limitsFrom(textsOf(LIMITS), { diskMustHold: false }, fields)).toEqual(
      older as typeof LIMITS,
    );
    expect(sameLimits(LIMITS, older as typeof LIMITS)).toBeTrue();
  });

  it('are compared without what comes beside them', () => {
    expect(sameLimits(LIMITS, { ...LIMITS, defaults: {} } as typeof LIMITS)).toBeTrue();
    expect(sameLimits(LIMITS, { ...LIMITS, maxHours: 1 })).toBeFalse();
  });

  it('says what the installation refuses in the words on screen', () => {
    const error = {
      message: 'memoryMi cannot be above 8192, the limit of this installation.',
    };
    expect(limitsErrorText(new HttpErrorResponse({ status: 400, error }))).toBe(
      'Memory: at most 8 GiB, the limit of this installation.',
    );
  });

  it('of a project only ever turn open addresses off', () => {
    expect(projectLimitsFrom(textsOf({}), { diskMustHold: false, openAddresses: true })).toBeNull();
    expect(projectLimitsFrom(textsOf({}), { diskMustHold: false, openAddresses: false })).toEqual({
      openAddresses: false,
    });
  });
});
