import { testApp, testGroup } from '../../stacks/testing/stack-fixture';
import { workloadRows } from './project-workloads-sections';

describe('what can be deleted from a project', () => {
  const target = (group: ReturnType<typeof testGroup>) =>
    workloadRows([group], null, () => 'main')[0].target?.id ?? null;

  it('is an application on its own, one whose removal stopped included', () => {
    expect(target(testGroup([testApp('web')]))).toBe('web');
    expect(target(testGroup([testApp('stuck', { status: 'deleting' } as never)]))).toBe('stuck');
  });

  it('is never one component of a bundle, nor what the caller may only read', () => {
    expect(target(testGroup([testApp('web')], { type: 'composed' as never }))).toBeNull();
    const readOnly = testApp('ro', { access: { tabs: [], readOnly: true } } as never);
    expect(target(testGroup([readOnly]))).toBeNull();
  });
});
