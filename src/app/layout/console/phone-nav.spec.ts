import { NavSection } from '../../ui/frame/sidenav';
import { CONSOLE_NAV } from './console-nav.config';
import { guestNav } from './guest-nav';
import { monitorItems, monitorLink, otherPages, phoneTabOf } from './phone-nav';

const sections = (nav = CONSOLE_NAV): NavSection[] =>
  nav.map((g) => ({
    label: g.label,
    items: g.entries.map((e) => ({
      id: e.id,
      label: e.label,
      link: e.link,
      icon: e.icon,
      locked: e.locked === true,
    })),
  }));

describe('phone navigation', () => {
  it('reaches every page the full dashboard lists, from the bar or from the list', () => {
    for (const all of [sections(), sections(guestNav(CONSOLE_NAV))]) {
      const reached = otherPages(all).flatMap((s) => s.items.map((i) => i.link));
      const expected = all.flatMap((s) => s.items.map((i) => i.link));
      const inTheBar = ['/inbox', '/workspaces', '/apps/applications'];
      expect(reached).toEqual(expected.filter((link) => !inTheBar.includes(link)));
    }
  });

  it('never leads a guest to a page that is closed to them from Monitor', () => {
    const all = sections(guestNav(CONSOLE_NAV));
    expect(monitorItems(all).map((t) => t.link)).toEqual([
      '/apps/applications',
      '/logs',
      '/space',
      '/space/live',
    ]);
  });

  it('leads whoever is trying Flui to the first page of Monitor open to them', () => {
    expect(monitorLink(sections(), false)).toBe('/monitor');
    expect(monitorLink(sections(guestNav(CONSOLE_NAV)), true)).toBe('/apps/applications');
    expect(monitorLink([], true)).toBeNull();
  });

  it('lights the tab a page belongs to', () => {
    const all = sections();
    const cases: [string, string | null][] = [
      ['/assistant', 'chat'],
      ['/inbox/waiting', 'approvals'],
      ['/agents/requests/42', 'approvals'],
      ['/agents', 'agents'],
      ['/workspaces/42/terminal', 'agents'],
      ['/operators/runs/42', 'approvals'],
      ['/operators', 'agents'],
      ['/monitor', 'monitor'],
      ['/apps/applications/42', 'monitor'],
      ['/apps/recap/42?tab=logs', 'monitor'],
      ['/apps/stacks/42/instances', 'monitor'],
      ['/apps/stack-instances/42', 'monitor'],
      ['/cluster/42/nodes', 'monitor'],
      ['/scaling', 'monitor'],
      ['/logs?level=error', 'monitor'],
      ['/logs/sign-ins/c1/main-worker-1', 'monitor'],
      ['/apps/data', 'all'],
      ['/more', 'all'],
      ['/account', null],
    ];
    for (const [url, tab] of cases)
      expect(phoneTabOf(url, all))
        .withContext(url)
        .toBe(tab as never);
  });
});
