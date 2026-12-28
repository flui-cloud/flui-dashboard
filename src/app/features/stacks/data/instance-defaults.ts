import { durationText } from './instance-view';
import {
  NetworkDraft,
  networkDraftOf,
  networkLabel,
  networkOf,
  portsText,
} from './instance-network';
import type { InstanceDefaults } from './stacks.service';
import { without } from './without';

export interface DefaultsDraft {
  readonly hours: number | null;
  readonly network: NetworkDraft;
  readonly opens: boolean;
}

export const defaultsDraftOf = (said: InstanceDefaults | null): DefaultsDraft => ({
  hours: said?.hours ?? null,
  network: networkDraftOf(said?.network),
  opens: said?.signIn === false,
});

/** Saving replaces them all, so what is not on screen goes back as it came. */
export function defaultsFrom(
  said: InstanceDefaults | null,
  { hours, network, opens }: DefaultsDraft,
): InstanceDefaults {
  const { signIn } = said ?? {};
  const reaches = networkOf(network);
  const asks = signIn ? { signIn } : {};
  return {
    ...without(said ?? {}, ['hours', 'network', 'signIn']),
    ...(hours ? { hours } : {}),
    ...(reaches ? { network: reaches } : {}),
    ...(opens ? { signIn: false } : asks),
  };
}

/** What the stack says of its instances, a line each. Empty when it says nothing. */
export function defaultsText(said: InstanceDefaults | null): { label: string; value: string }[] {
  const { hours, network, signIn } = said ?? {};
  return [
    ...(hours ? [{ label: 'They last', value: durationText(hours) }] : []),
    ...(network ? [{ label: 'They can reach', value: networkLabel(network) }] : []),
    ...(signIn === undefined
      ? []
      : [
          {
            label: 'Who can open them',
            value: signIn
              ? 'Whoever signs in and may see them'
              : 'Anybody who has an address, without signing in, unless they share applications with this stack',
          },
        ]),
  ];
}

/** The same with each address, for whoever has to see what changed. */
export const defaultsLines = (said: InstanceDefaults | null): readonly string[] => {
  const lines = defaultsText(said).map(({ label, value }) => `${label}: ${value}`);
  const listed = said?.network?.addresses ?? [];
  const all = [
    ...lines,
    ...listed.map(({ address, ports }) => `${address}, ports ${portsText(ports)}`),
  ];
  return all.length ? all : ['What Flui gives to any instance.'];
};

export const sameDefaults = (
  one: InstanceDefaults | null,
  other: InstanceDefaults | null,
): boolean => asText(one) === asText(other);

const asText = (said: InstanceDefaults | null): string =>
  JSON.stringify(Object.entries(said ?? {}).sort(([a], [b]) => a.localeCompare(b)));
