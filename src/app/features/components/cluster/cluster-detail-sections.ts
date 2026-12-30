import { ResourceNavGroup, ResourceNavItem } from '../../../ui/frame/resource-nav';

export interface ClusterSection {
  readonly label: string;
  readonly route: string;
  readonly reads?: string;
  /** Without both, it is not shown and nothing is asked for it. */
  readonly needs?: { readonly section: string; readonly permission: string };
}

export const LEFTOVERS_SECTION: ClusterSection = {
  label: 'Left behind',
  route: 'leftovers',
  reads: '/infrastructure/leftovers',
  needs: { section: 'infrastructure', permission: 'cluster:read' },
};

export const mayOpen = (
  { needs }: ClusterSection,
  held: { can(key: string): boolean; hasSection(key: string): boolean },
): boolean => !needs || (held.hasSection(needs.section) && held.can(needs.permission));

export const CLUSTER_SECTIONS: readonly ClusterSection[] = [
  { label: 'Overview', route: 'overview' },
  { label: 'Monitoring', route: 'monitoring' },
  { label: 'Logs', route: 'logs', reads: '/logs' },
  { label: 'Problems', route: 'problems', reads: '/problems' },
  { label: 'Nodes', route: 'nodes' },
  {
    label: 'High availability',
    route: 'availability',
    reads: '/infrastructure/clusters/:id/high-availability',
  },
  { label: 'Scaling', route: 'scaling', reads: '/infrastructure/clusters/:id/scaling' },
  { label: 'Pricing', route: 'pricing', reads: '/infrastructure/clusters/:id/billing' },
  { label: 'Network', route: 'network' },
  { label: 'Firewall', route: 'firewall', reads: '/firewalls/cluster/:id' },
  { label: 'DNS', route: 'dns', reads: '/clusters/:id/dns-zone/issuers' },
  { label: 'Storage', route: 'storage', reads: '/infrastructure/clusters/:id/storage' },
  LEFTOVERS_SECTION,
  {
    label: 'Variables',
    route: 'variables',
    reads: '/variables/clusters/:id/namespaces/default',
  },
  {
    label: 'Security',
    route: 'security',
    reads: '/infrastructure/clusters/:id/ssh-access',
  },
];

const GROUP_OF: Record<string, string> = {
  monitoring: 'Operate',
  logs: 'Operate',
  problems: 'Operate',
  nodes: 'Operate',
  availability: 'Operate',
  scaling: 'Capacity',
  pricing: 'Capacity',
  network: 'Network',
  firewall: 'Network',
  dns: 'Network',
  storage: 'Configure',
  leftovers: 'Configure',
  variables: 'Configure',
  security: 'Configure',
};

const ORDER = ['Operate', 'Capacity', 'Network', 'Configure'];

export function clusterDetailNav(sections: readonly ClusterSection[]): ResourceNavGroup[] {
  const item = (s: ClusterSection): ResourceNavItem => ({
    label: s.label,
    link: [s.route],
    testId: `cluster-section-${s.route}`,
  });
  const ungrouped = sections.filter((s) => !GROUP_OF[s.route]).map(item);
  const groups = ORDER.map((label) => ({
    label,
    items: sections.filter((s) => GROUP_OF[s.route] === label).map(item),
  })).filter((g) => g.items.length > 0);
  return [{ label: null, items: ungrouped }, ...groups];
}
