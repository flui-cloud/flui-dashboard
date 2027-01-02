import type { AppGroupView } from '../../model/application.models';
import { mayBeGiven } from './apps-to-give';

const group = (id: string, over: object = {}, main: object = {}): AppGroupView =>
  ({
    id: `group-${id}`,
    name: id,
    primaryComponentId: id,
    components: [{ id, clusterId: 'c1', status: 'running', kind: 'APPLICATION', ...main }],
    ...over,
  }) as never;

describe('the applications that can be given a model', () => {
  it('are the ones of the cluster that have none, by name', () => {
    const groups = [
      group('shop'),
      group('blog'),
      group('given'),
      group('elsewhere', {}, { clusterId: 'c2' }),
      group('database', {}, { kind: 'DATABASE' }),
      group('flui-own', {}, { kind: 'SYSTEM' }),
      group('gateway', { catalogSlug: 'litellm' }),
      group('gone', {}, { status: 'deleted' }),
    ];
    expect(mayBeGiven(groups, 'c1', ['given']).map((app) => app.name)).toEqual(['blog', 'shop']);
  });

  it('name an install of several parts once, by its main part', () => {
    const install = group('web', {
      name: 'Metabase',
      components: [
        { id: 'db', clusterId: 'c1', status: 'running', kind: 'DATABASE' },
        { id: 'web', clusterId: 'c1', status: 'running', kind: 'APPLICATION' },
      ],
    });
    expect(mayBeGiven([install], 'c1', [])).toEqual([{ id: 'web', name: 'Metabase' }]);
    expect(mayBeGiven([install], 'c1', ['web'])).toEqual([]);
  });
});
