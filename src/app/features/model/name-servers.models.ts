export type NameServersChoice = { source: 'addresses'; servers: string[] } | { source: 'provider' };

export interface ReadyNameServers {
  readonly id: string;
  readonly label: string;
  readonly servers: readonly string[];
}

export const READY_NAME_SERVERS: readonly ReadyNameServers[] = [
  { id: 'quad9-cloudflare', label: 'Quad9 and Cloudflare', servers: ['9.9.9.10', '1.1.1.1'] },
  { id: 'cloudflare-google', label: 'Cloudflare and Google', servers: ['1.1.1.1', '8.8.8.8'] },
];

/** What a new cluster starts with when nobody chooses. */
export const DEFAULT_NAME_SERVERS: NameServersChoice = {
  source: 'addresses',
  servers: [...READY_NAME_SERVERS[0].servers],
};

export const MOST_NAME_SERVERS = 3;

export const SLOW_FOR_NEW_NAMES =
  'Certificates for new addresses can take up to about an hour: these name servers may remember for a while that an address does not exist yet.';

const SEEN_AT_ONCE = new Set([
  '9.9.9.10',
  '149.112.112.10',
  '9.9.9.9',
  '149.112.112.112',
  '1.1.1.1',
  '1.0.0.1',
  '8.8.8.8',
  '8.8.4.4',
]);

export function readyOf(choice: NameServersChoice): ReadyNameServers | null {
  if (choice.source === 'provider') return null;
  const said = choice.servers.join(' ');
  return READY_NAME_SERVERS.find((one) => one.servers.join(' ') === said) ?? null;
}

export function describeNameServers(choice: NameServersChoice): string {
  if (choice.source === 'provider') return "The provider's own";
  return readyOf(choice)?.label ?? choice.servers.join(', ');
}

export function slowForNewNames(choice: NameServersChoice): boolean {
  return choice.source === 'provider' || choice.servers.some((one) => !SEEN_AT_ONCE.has(one));
}

/** Applications on Google Cloud cannot reach the one its servers are given. */
export const providerHasItsOwn = (provider: string | null | undefined): boolean =>
  provider !== 'google';

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/** Why an address cannot be used, or null. */
export function wrongNameServer(address: string, others: readonly string[] = []): string | null {
  if (address.includes(':')) return 'Write its IPv4 address. Flui adds IPv6 by itself.';
  if (!IPV4.test(address)) return 'Write an IP address, for example 9.9.9.10.';
  const first = Number(address.split('.')[0]);
  if (first === 0 || first === 127 || first >= 224 || address.startsWith('169.254.')) {
    return 'Applications cannot reach this address.';
  }
  if (address.startsWith('10.42.') || address.startsWith('10.43.')) {
    return 'This is inside the cluster itself. Choose one outside it.';
  }
  return others.includes(address) ? 'It is already in the list.' : null;
}
