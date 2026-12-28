import { ApplicationGroupDto } from '../../core/api/model/applicationGroupDto';
import { aggregateStatus } from '../service/application.service';
import { testApp, testGroup } from '../stacks/testing/stack-fixture';
import { StackRecord, holdsInstalls, stackRecordsOf, withStacks } from './stack-groups';

describe('the groups of a list, with saved stacks', () => {
  const web = testApp('web', { url: 'https://web.example.com' });
  const db = testApp('db', { kind: 'DATABASE' as never, status: 'failed' });
  const photos = testApp('photos', { catalogInstallId: 'i1' });
  const photosDb = testApp('photos-db', { catalogInstallId: 'i1' });
  const alone = testApp('alone');
  const groups = [
    testGroup([web]),
    testGroup([db]),
    testGroup([photos, photosDb], { id: 'i1', name: 'Photos', type: 'composed' as never }),
    testGroup([alone]),
  ];
  const stack = (memberIds: string[]): StackRecord => ({
    id: 's1',
    name: 'Shop',
    clusterId: 'c1',
    createdAt: '2026-12-20T10:00:00Z',
    primaryComponentId: 'db',
    memberIds,
  });

  it('is the very same list when there is no stack', () => {
    expect(withStacks(groups, [], aggregateStatus)).toBe(groups);
    expect(stackRecordsOf([{ components: [web] } as unknown as ApplicationGroupDto])).toEqual([]);
  });

  it('shows a stack once, holding whole installs, and leaves the rest as it was', () => {
    const listed = withStacks(
      groups,
      [stack(['web', 'db', 'photos', 'photos-db'])],
      aggregateStatus,
    );
    expect(listed.map((g) => g.name).sort()).toEqual(['Shop', 'alone']);
    const shop = listed.find((g) => g.stackId === 's1')!;
    expect(shop.units?.map((u) => u.name)).toEqual(['web', 'db', 'Photos']);
    expect(shop.status).toBe('failed');
    expect(listed.find((g) => g.name === 'alone')).toBe(groups[3]);
  });

  it('stands for a stack with an application rather than its database', () => {
    const [shop] = withStacks(groups, [stack(['web', 'db'])], aggregateStatus);
    expect(shop.primaryComponentId).toBe('web');
    expect(shop.url).toBe('https://web.example.com');
  });

  it('drops a stack whose applications are all gone', () => {
    expect(withStacks(groups, [stack(['gone'])], aggregateStatus)).toBe(groups);
  });

  it('knows when the names of installs have to be asked for', () => {
    const group = (over: object) => over as unknown as ApplicationGroupDto;
    expect(holdsInstalls([group({ stackId: 's1', components: [web] })])).toBeFalse();
    expect(holdsInstalls([group({ stackId: 's1', components: [photos] })])).toBeTrue();
    expect(holdsInstalls([group({ components: [photos] })])).toBeFalse();
  });
});
