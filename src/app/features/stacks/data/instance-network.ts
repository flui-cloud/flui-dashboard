import type { EgressPortDto } from '../../../core/api/model/egressPortDto';
import type { InstanceNetworkDto } from '../../../core/api/model/instanceNetworkDto';
import type { InstanceNetworkShownDto } from '../../../core/api/model/instanceNetworkShownDto';
import type { StackInstanceDto } from '../../../core/api/model/stackInstanceDto';

export type InstanceNetwork = InstanceNetworkDto;
export type ShownNetwork = InstanceNetworkShownDto;
export type NetworkMode = InstanceNetworkDto.ModeEnum;

/** One address as a person writes it, with its ports in one line. */
export interface AddressText {
  readonly address: string;
  readonly ports: string;
}

/** Without a mode nobody chose, and what is usual holds. */
export interface NetworkDraft {
  readonly mode: NetworkMode | '';
  readonly addresses: readonly AddressText[];
}

export const UNSAID: NetworkDraft = { mode: '', addresses: [] };
export const NO_ADDRESS: AddressText = { address: '', ports: '' };
export const MOST_ADDRESSES = 10;
const MOST_PORTS = 10;

const list = new Intl.ListFormat('en-GB');

/** Null for one that asks for a sign-in. An older API does not say what is used through it. */
export function openToAnybody({
  signIn,
  usedByAnybody,
}: Partial<Pick<StackInstanceDto, 'signIn' | 'usedByAnybody'>>): string | null {
  if (signIn !== false) return null;
  const used = usedByAnybody?.length ? `, and use ${list.format(usedByAnybody)} through it` : '';
  return `Anybody with its address can open it without signing in${used}`;
}

export const NOT_ON_NAMES = 'It works on addresses, not on names.';

/** Said wherever the internet is what an instance reaches. */
export const OPEN_REACHES = 'Production services with a public address included';

export const NETWORKS: readonly { readonly mode: NetworkMode; readonly label: string }[] = [
  { mode: 'open', label: 'The internet' },
  { mode: 'listed', label: 'Only some addresses' },
  { mode: 'closed', label: 'Nothing outside of it' },
];

export const networkLabel = ({ mode }: Pick<InstanceNetwork, 'mode'>): string =>
  NETWORKS.find((n) => n.mode === mode)?.label ?? mode;

/** TCP goes without saying. */
export const portsText = (ports: readonly EgressPortDto[]): string =>
  ports.map(({ port, protocol }) => (protocol === 'TCP' ? `${port}` : `${port}/UDP`)).join(', ');

const PORT = /^(\d{1,5})(?:\/(tcp|udp))?$/i;

/** Null while one of them is not a port, or there is none or too many. */
export function portsOf(text: string): EgressPortDto[] | null {
  const found = text
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((one): EgressPortDto | null => {
      const [, port, protocol] = PORT.exec(one) ?? [];
      return +port >= 1 && +port <= 65535
        ? { port: +port, protocol: protocol?.toUpperCase() === 'UDP' ? 'UDP' : 'TCP' }
        : null;
    });
  return found.length && found.length <= MOST_PORTS && found.every((p) => p !== null)
    ? found
    : null;
}

const ADDRESS = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/;

function isAddress(text: string): boolean {
  const [, ...parts] = ADDRESS.exec(text.trim()) ?? [];
  const [a, b, c, d, range = '32'] = parts;
  return parts.length > 0 && [a, b, c, d].every((n) => +n <= 255) && +range <= 32;
}

export const addressProblem = ({ address }: AddressText): string | null =>
  !address.trim() || isAddress(address) ? null : 'An address as 198.51.100.7 or 198.51.100.0/24.';

export const portsProblem = ({ ports }: AddressText): string | null =>
  !ports.trim() || portsOf(ports) ? null : 'Up to 10 ports, as 443 or 53/UDP.';

export const networkDraftOf = (network: InstanceNetwork | null | undefined): NetworkDraft =>
  network
    ? {
        mode: network.mode,
        addresses: (network.addresses ?? []).map(({ address, ports }) => ({
          address,
          ports: portsText(ports),
        })),
      }
    : UNSAID;

/** Null when nobody chose, or while the list is not whole. */
export function networkOf({ mode, addresses }: NetworkDraft): InstanceNetwork | null {
  if (!mode) return null;
  if (mode !== 'listed') return { mode };
  const listed = addresses.flatMap((one) => {
    const ports = portsOf(one.ports);
    return isAddress(one.address) && ports ? [{ address: one.address.trim(), ports }] : [];
  });
  return listed.length && listed.length === addresses.length ? { mode, addresses: listed } : null;
}

export const isUnfinished = (draft: NetworkDraft): boolean => !!draft.mode && !networkOf(draft);
