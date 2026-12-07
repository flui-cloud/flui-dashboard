export interface SpaceAmount {
  used: string | null;
  hard: string;
}

export interface GuestSpace {
  hasArea: boolean;
  clusterId: string | null;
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
  /** The reading, as the metric strip shows it. */
  value: string;
  caption: string;
  /** Share of the limit, null when use is not known. */
  percent: number | null;
  warning: boolean;
}

/** Above this share of a limit a reading asks for attention. */
export const SPACE_WARN_AT = 80;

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

const cores = (m: number): string => {
  if (m < 1000) return `${m}m`;
  const n = Number((m / 1000).toFixed(2));
  return `${n} ${n === 1 ? 'core' : 'cores'}`;
};
const size = (mi: number): string =>
  mi >= 1024 ? `${Number((mi / 1024).toFixed(1))} GiB` : `${Math.round(mi)} MiB`;
const pct = (used: number, hard: number): number =>
  hard > 0 ? Math.min(100, (used / hard) * 100) : 0;

/** One reading per limit of the space; a use that could not be read says so. */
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
      return {
        key,
        label,
        value: '—',
        caption: `Use not known · limit ${show(hard)}`,
        percent: null,
        warning: false,
      };
    }
    const used = parse(amount.used);
    const share = pct(used, hard);
    return {
      key,
      label,
      value: `${share.toFixed(1)}%`,
      caption: `${show(used)} of ${show(hard)}`,
      percent: share,
      warning: share >= SPACE_WARN_AT,
    };
  };
  const copies = (amount: SpaceAmount): SpaceMeter => {
    const hard = Number.parseInt(amount.hard, 10) || 0;
    if (amount.used === null) {
      return {
        key: 'pods',
        label: 'Running copies',
        value: '—',
        caption: `Use not known · limit ${hard}`,
        percent: null,
        warning: false,
      };
    }
    const used = Number.parseInt(amount.used, 10) || 0;
    const share = pct(used, hard);
    return {
      key: 'pods',
      label: 'Running copies',
      value: `${used} of ${hard}`,
      caption: 'Copies of your applications running now',
      percent: share,
      warning: share >= SPACE_WARN_AT,
    };
  };
  return [
    row('cpu', 'CPU', quota.cpu, cpuMillis, cores),
    row('memory', 'Memory', quota.memory, mebibytes, size),
    row('storage', 'Disk', quota.storage, mebibytes, size),
    copies(quota.pods),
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

/** The option with the lowest monthly price, leaving out the ones that could not be priced. */
export function cheapestOf<T extends { monthlyNet: number | null }>(
  options: readonly T[],
): T | null {
  let best: T | null = null;
  for (const option of options) {
    if (option.monthlyNet === null) continue;
    if (best === null || option.monthlyNet < best.monthlyNet!) best = option;
  }
  return best;
}
