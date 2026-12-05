export interface SpaceAmount {
  used: string | null;
  hard: string;
}

export interface GuestSpace {
  hasArea: boolean;
  provider: string | null;
  region: string | null;
  quota: { cpu: SpaceAmount; memory: SpaceAmount; storage: SpaceAmount; pods: SpaceAmount };
  applications: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    replicas: number;
    cpuRequest: string | null;
    memoryRequest: string | null;
  }>;
}

export interface SpaceMeter {
  key: 'cpu' | 'memory' | 'storage' | 'pods';
  label: string;
  percent: number;
  aside: string;
}

const MEBI: Record<string, number> = {
  Ki: 1 / 1024,
  Mi: 1,
  Gi: 1024,
  Ti: 1024 * 1024,
  K: 1000 / 1048576,
  M: 1_000_000 / 1048576,
  G: 1_000_000_000 / 1048576,
};

/** Millicores; "2" is two cores. */
export function cpuMillis(value: string | null | undefined): number {
  if (!value) return 0;
  if (value.endsWith('m')) return Number.parseInt(value, 10) || 0;
  return Math.round((Number.parseFloat(value) || 0) * 1000);
}

/** Mebibytes; a figure with no unit is bytes, as Kubernetes counts it. */
export function mebibytes(value: string | null | undefined): number {
  if (!value) return 0;
  const m = /^(\d+(?:\.\d+)?)([KMGT]i?)?$/.exec(value.trim());
  if (!m) return 0;
  const n = Number.parseFloat(m[1]);
  return m[2] ? n * (MEBI[m[2]] ?? 0) : n / 1048576;
}

const cores = (m: number): string =>
  m >= 1000 ? `${Number((m / 1000).toFixed(2))} cores` : `${m}m`;
const size = (mi: number): string =>
  mi >= 1024 ? `${Number((mi / 1024).toFixed(1))} GiB` : `${Math.round(mi)} MiB`;
const pct = (used: number, hard: number): number =>
  hard > 0 ? Math.min(100, Math.round((used / hard) * 100)) : 0;

/** One bar per limit of the space; an unknown use is drawn empty and said so. */
export function spaceMeters(quota: GuestSpace['quota']): SpaceMeter[] {
  const row = (
    key: SpaceMeter['key'],
    label: string,
    amount: SpaceAmount,
    parse: (v: string | null) => number,
    show: (n: number) => string,
  ): SpaceMeter => {
    const hard = parse(amount.hard);
    if (amount.used === null) {
      return { key, label, percent: 0, aside: `use not known · ${show(hard)}` };
    }
    const used = parse(amount.used);
    return { key, label, percent: pct(used, hard), aside: `${show(used)} of ${show(hard)}` };
  };
  return [
    row('cpu', 'CPU', quota.cpu, cpuMillis, cores),
    row('memory', 'Memory', quota.memory, mebibytes, size),
    row('storage', 'Disk', quota.storage, mebibytes, size),
    row('pods', 'Running copies', quota.pods, (v) => Number.parseInt(v ?? '0', 10) || 0, String),
  ];
}

const PROVIDERS: Record<string, string> = {
  hetzner: 'Hetzner',
  scaleway: 'Scaleway',
  contabo: 'Contabo',
  ovh: 'OVHcloud',
  byos: 'Your own server',
};

/** Where the space runs, as a person reads it: provider and region, no machine. */
export function whereItRuns(space: Pick<GuestSpace, 'provider' | 'region'>): string | null {
  const provider = space.provider
    ? (PROVIDERS[space.provider.toLowerCase()] ?? space.provider)
    : null;
  return [provider, space.region].filter(Boolean).join(' · ') || null;
}
