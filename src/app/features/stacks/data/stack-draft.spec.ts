import { testApp, testGroup, testStack } from '../testing/stack-fixture';
import {
  addressProblem,
  candidatesFrom,
  componentsOf,
  dependenciesOf,
  freeName,
  nameProblem,
  proposalsFrom,
  requestOf,
} from './stack-draft';

describe('putting a stack together', () => {
  const api = testApp('api', { name: 'Shop API' });
  const web = testApp('web', { catalogInstallId: 'i1' });
  const db = testApp('db', { catalogInstallId: 'i1' });
  const photos = testGroup([web, db], { id: 'i1', name: 'Photos', catalogInstallId: 'i1' });

  it('offers what is free, in a project and not read-only', () => {
    const readOnly = testApp('ro', { access: { tabs: [], readOnly: true } } as never);
    const offered = candidatesFrom([
      testGroup([api]),
      photos,
      testGroup([testApp('no-project', { projectId: null } as never)]),
      testGroup([testApp('leaving', { status: 'deleting' } as never)]),
      testGroup([readOnly]),
      testGroup([testApp('grouped')], { stackId: 's1' }),
    ]);
    expect(offered.map((c) => c.title)).toEqual(['Photos', 'Shop API']);
    expect(offered[0].detail).toBe('From the catalog, 2 applications');
  });

  it('names a component by the rule of the API, and never twice', () => {
    expect(freeName('Shop API!', [])).toBe('shop-api');
    expect(freeName('Shop API', ['shop-api', 'shop-api-2'])).toBe('shop-api-3');
    expect(freeName('___', [])).toBe('component');
    expect(nameProblem('Bad Name', ['Bad Name'])).toContain('lowercase');
    expect(nameProblem('api', ['api', 'api'])).toContain('twice');
    expect(nameProblem('api', ['api'])).toBeNull();
  });

  it('refuses an address that carries a password or a query', () => {
    expect(addressProblem('smtp.example.com:587')).toBeNull();
    expect(addressProblem('https://api.example.com/v1')).toBeNull();
    expect(addressProblem('https://user:secret@api.example.com')).not.toBeNull();
    expect(addressProblem('https://api.example.com?key=1')).not.toBeNull();
  });

  it('folds suggestions into whole components, each with why and the variable', () => {
    const { components, shared } = proposalsFrom(
      [
        {
          applicationId: 'api',
          components: [
            {
              applicationId: 'db',
              name: 'db',
              slug: 'db',
              projectId: 'p1',
              clusterId: 'c1',
              stackId: null,
              reasons: [
                {
                  source: 'variable' as never,
                  fromApplicationId: 'api',
                  toApplicationId: 'db',
                  variable: 'DATABASE_URL',
                },
              ],
            },
            {
              applicationId: 'web',
              name: 'web',
              slug: 'web',
              projectId: 'p1',
              clusterId: 'c1',
              stackId: null,
              reasons: [
                {
                  source: 'same-install' as never,
                  fromApplicationId: 'db',
                  toApplicationId: 'web',
                },
              ],
            },
          ],
          sharedDependencies: [],
        },
      ],
      [testGroup([api]), photos],
    );
    expect(shared).toEqual([]);
    expect(components).toHaveSize(1);
    expect(components[0].title).toBe('Photos');
    expect(components[0].reasons).toEqual([
      'Shop API uses db through the variable DATABASE_URL',
      'Installed together with db',
    ]);
  });

  describe('what is sent', () => {
    const stack = testStack({
      sharedDependencies: [
        {
          name: 'mail',
          applicationId: null,
          applicationName: null,
          address: 'smtp.example.com',
          onCopy: 'ask',
          unavailable: false,
          deleted: false,
        },
        {
          name: 'secret',
          applicationId: null,
          applicationName: null,
          address: null,
          onCopy: 'share',
          unavailable: true,
          deleted: false,
        },
      ],
    });
    const components = componentsOf(stack, [testGroup([api]), photos]);
    const before = dependenciesOf(stack);

    it('is one application for each component, installs included', () => {
      expect(requestOf(components, before, before).components).toEqual([
        { applicationId: 'api', name: 'api' },
        { applicationId: 'web', name: 'photos' },
      ]);
    });

    it('leaves the shared dependencies out when they did not change', () => {
      expect('sharedDependencies' in requestOf(components, before, before)).toBeFalse();
    });

    it('keeps what to do on a copy, and never sends one that is not visible', () => {
      const renamed = before.map((d) => (d.name === 'mail' ? { ...d, name: 'smtp' } : d));
      expect(requestOf(components, renamed, before).sharedDependencies).toEqual([
        { name: 'smtp', address: 'smtp.example.com', onCopy: 'ask' },
      ]);
    });

    it('never sends back an address that is not the real one', () => {
      for (const address of ['host-0123456789ab.mask.invalid', '203.0.113.7', '2001:db8:1:2:3:4']) {
        const hidden = dependenciesOf(
          testStack({
            sharedDependencies: [{ ...stack.sharedDependencies[0], address }],
          }),
        );
        const renamed = hidden.map((d) => ({ ...d, name: 'smtp' }));
        expect('sharedDependencies' in requestOf(components, renamed, hidden)).toBeFalse();
        expect('sharedDependencies' in requestOf(components, [], hidden)).toBeFalse();
      }
    });
  });
});
