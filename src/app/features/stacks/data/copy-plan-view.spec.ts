import { testClonePlan, testInstancePlan } from '../testing/copy-fixture';
import { countsText, needText, networkNote, roomText } from './copy-plan-view';

describe('what is said of a copy before it is made', () => {
  it('says what it needs and where the limits are', () => {
    expect(needText({ cpuMillicores: 1500, memoryMi: 3072, storageMi: 10240 })).toBe(
      'It needs 1.5 cores, 3 GiB of memory and 10 GiB of volumes.',
    );
    expect(needText({ cpuMillicores: 1000, memoryMi: 512, storageMi: 0 })).toBe(
      'It needs 1 core and 512 MiB of memory.',
    );
    expect(countsText(testInstancePlan())).toContain('1 of 3 for this stack');
    expect(countsText({})).toBeNull();
    expect(roomText('new_server')).toContain('may cost money');
  });

  it('repeats what the API says of the networks, only for a copy that reaches the original', () => {
    const said = 'Nothing separates the networks of the two in one project.';
    expect(networkNote(testClonePlan({ reachesOriginal: true, notes: ['Other.', said] }))).toBe(
      said,
    );
    expect(networkNote(testClonePlan({ notes: [said] }))).toBeNull();
  });
});
