import { CONSOLE_NAV } from './console-nav.config';
import { guestNav } from './guest-nav';

describe('guestNav', () => {
  const nav = guestNav(CONSOLE_NAV);

  it('puts the guest’s own pages first and the installation’s last, locked', () => {
    expect(nav.map((g) => g.label)).toEqual([
      null,
      'Workloads',
      'Delivery',
      'Your space',
      'Account',
      'Installation',
    ]);
    const space = nav.find((g) => g.label === 'Your space')!;
    expect(space.entries.map((e) => e.link)).toEqual([
      '/space',
      '/space/live',
      '/space/backups',
      '/space/domains',
      '/space/security',
      '/space/costs',
      '/space/export',
    ]);
    const installation = nav.find((g) => g.label === 'Installation')!;
    expect(installation.entries.length).toBeGreaterThan(10);
    expect(installation.entries.every((e) => e.locked)).toBeTrue();
  });

  it('leaves out the clusters, system apps, the registry and the GitHub app', () => {
    const ids = nav.flatMap((g) => g.entries.map((e) => e.id));
    for (const id of ['clusters', 'system', 'registry', 'github']) {
      expect(ids).not.toContain(id);
    }
  });
});
