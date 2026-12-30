import { NavItem, NavSection } from '../../ui/frame/sidenav';

/** What Monitor gathers: the pages that say how things are going right now. */
const MONITOR = [
  'applications',
  'clusters',
  'compute',
  'scaling',
  'live',
  'logs',
  'space',
  'space-live',
];

/** What the bar below already leads to. */
const IN_THE_BAR = new Set(['inbox', 'workspaces', 'applications']);

const under = (url: string, link: string): boolean =>
  url === link || url.startsWith(link + '/') || url.startsWith(link + '?');

const items = (sections: readonly NavSection[]): NavItem[] => sections.flatMap((s) => s.items);

export function monitorItems(sections: readonly NavSection[]): NavItem[] {
  const open = items(sections).filter((i) => !i.locked);
  return MONITOR.flatMap((id) => open.filter((i) => i.id === id));
}

/** Where Monitor starts: whoever tries Flui has only some of its pages, or none. */
export const monitorLink = (sections: readonly NavSection[], guest: boolean): string | null =>
  guest ? (monitorItems(sections)[0]?.link ?? null) : '/monitor';

export function otherPages(sections: readonly NavSection[]): NavSection[] {
  return sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !IN_THE_BAR.has(i.id)) }))
    .filter((s) => s.items.length > 0);
}

export type PhoneTab = 'chat' | 'monitor' | 'agents' | 'approvals' | 'all';

/** The tab a page is under; the account is under none. */
export function phoneTabOf(url: string, sections: readonly NavSection[]): PhoneTab | null {
  if (under(url, '/assistant')) return 'chat';
  if (['/inbox', '/agents/requests', '/operators/runs'].some((link) => under(url, link))) {
    return 'approvals';
  }
  if (['/workspaces', '/agents', '/operators'].some((link) => under(url, link))) return 'agents';
  if (
    under(url, '/monitor') ||
    /^\/apps\/(recap|applications|stacks|stack-instances)(\/|\?|$)/.test(url)
  )
    return 'monitor';
  if (monitorItems(sections).some((i) => under(url, i.link))) return 'monitor';
  return under(url, '/account') ? null : 'all';
}
