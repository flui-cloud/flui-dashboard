import { NavEntry, NavGroup } from './console-nav.config';

/** The pages that are a signed-in demo guest's own, in place of the installation's. */
const SPACE_PAGES: readonly NavEntry[] = [
  {
    id: 'space',
    label: 'Usage',
    link: '/space',
    icon: 'lucideBoxes',
    keywords: ['quota', 'usage'],
  },
  {
    id: 'space-live',
    label: 'Live',
    link: '/space/live',
    icon: 'lucideActivity',
    keywords: ['traffic', 'now'],
  },
  {
    id: 'space-backups',
    label: 'Backups',
    link: '/space/backups',
    icon: 'lucideHistory',
    keywords: ['dump', 'restore'],
  },
  {
    id: 'space-domains',
    label: 'Domains',
    link: '/space/domains',
    icon: 'lucideGlobe',
    keywords: ['address', 'certificate'],
  },
  {
    id: 'space-security',
    label: 'Security',
    link: '/space/security',
    icon: 'lucideShieldCheck',
    keywords: ['vulnerabilities'],
  },
  {
    id: 'space-costs',
    label: 'What it would cost',
    link: '/space/costs',
    icon: 'lucideEuro',
    keywords: ['price', 'estimate'],
  },
  {
    id: 'space-export',
    label: 'Export',
    link: '/space/export',
    icon: 'lucideArrowLeftRight',
    keywords: ['migrate', 'download'],
  },
];

const OWN = ['overview', 'topology', 'logs'];
const WORKLOADS = ['applications', 'data', 'projects'];
const DELIVERY = ['deploy', 'catalog', 'repositories', 'templates'];
const ACCOUNT = ['agents', 'settings'];
const INSTALLATION = [
  'compute',
  'scaling',
  'networks',
  'firewall',
  'domains',
  'ssh-keys',
  'platform',
  'live',
  'backups',
  'migrations',
  'costs',
  'mail',
  'providers',
  'access',
  'security',
  'updates',
];

/**
 * A signed-in demo guest's menu: what is theirs first, then the installation's
 * sections, locked, which open onto why they are not in the free trial.
 */
export function guestNav(nav: readonly NavGroup[]): NavGroup[] {
  const byId = new Map(nav.flatMap((group) => group.entries).map((e) => [e.id, e]));
  const pick = (ids: readonly string[], locked = false): NavEntry[] =>
    ids.flatMap((id) => {
      const entry = byId.get(id);
      return entry ? [locked ? { ...entry, locked: true } : entry] : [];
    });
  return [
    { label: null, entries: pick(OWN) },
    { label: 'Workloads', entries: pick(WORKLOADS) },
    { label: 'Delivery', entries: pick(DELIVERY) },
    { label: 'Your space', entries: SPACE_PAGES },
    { label: 'Account', entries: pick(ACCOUNT) },
    { label: 'Installation', entries: pick(INSTALLATION, true) },
  ];
}
