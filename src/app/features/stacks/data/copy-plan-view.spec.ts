import { LIMITS, testInstancePlan } from '../testing/copy-fixture';
import { countsText, needText, roomState } from './copy-plan-view';

describe('what is said of a copy before it is made', () => {
  it('says what it needs in numbers', () => {
    expect(needText({ cpuMillicores: 1500, memoryMi: 3072, storageMi: 10240 })).toBe(
      '1.5 cores, 3 GiB of memory, 10 GiB of volumes',
    );
    expect(needText({ cpuMillicores: 1000, memoryMi: 512, storageMi: 0 })).toBe(
      '1 core, 512 MiB of memory',
    );
  });

  it('counts the instances where the fewest are left', () => {
    expect(countsText(testInstancePlan())).toBe('1 of 3 in this stack');
    const counted = { stack: 1, project: 1, installation: LIMITS.perInstallation - 1 };
    expect(countsText(testInstancePlan({ counted }))).toBe('9 of 10 in all');
    expect(countsText({})).toBeNull();
  });

  it('says that a server may cost money, and when nobody knows whether there is room', () => {
    expect(roomState('new_server')).toEqual({
      tone: 'warning',
      label: 'Waits for a new server, which may cost money',
    });
    expect(roomState(null)?.label).toBe('Not known');
    expect(roomState('none')).toBeNull();
  });
});
