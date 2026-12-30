import { curlOf } from './address-keys';
import {
  AddressText,
  addressProblem,
  isUnfinished,
  networkDraftOf,
  networkOf,
  portsOf,
  portsText,
} from './instance-network';

describe('what an instance can reach, as a person writes it', () => {
  const one = (address: string, ports = '443'): AddressText => ({ address, ports });

  it('takes addresses and ranges, not names', () => {
    for (const good of ['198.51.100.7', ' 198.51.100.0/24 ', '']) {
      expect(addressProblem(one(good)))
        .withContext(good)
        .toBeNull();
    }
    for (const bad of ['db.example.com', '198.51.100', '300.1.1.1', '198.51.100.0/33', '::1']) {
      expect(addressProblem(one(bad)))
        .withContext(bad)
        .not.toBeNull();
    }
  });

  it('reads ports in one line, TCP unless said', () => {
    const ports = portsOf('443 5432/tcp, 53/UDP')!;
    expect(ports.map((p) => p.protocol)).toEqual(['TCP', 'TCP', 'UDP']);
    expect(portsText(ports)).toBe('443, 5432, 53/UDP');
    for (const bad of ['', '0', '65536', 'https', '1 2 3 4 5 6 7 8 9 10 11']) {
      expect(portsOf(bad)).withContext(bad).toBeNull();
    }
  });

  it('is whole only when each address has its ports', () => {
    const half = { mode: 'listed' as const, addresses: [one('198.51.100.7'), one('', '')] };
    expect(networkOf(half)).toBeNull();
    expect(isUnfinished(half)).toBeTrue();
    expect(isUnfinished(networkDraftOf(null))).toBeFalse();
    expect(networkOf({ mode: 'closed', addresses: [one('')] })).toEqual({ mode: 'closed' });
  });

  it('comes back as it was given', () => {
    const network = {
      mode: 'listed' as const,
      addresses: [{ address: '198.51.100.7/32', ports: [{ port: 53, protocol: 'UDP' as const }] }],
    };
    expect(networkOf(networkDraftOf(network))).toEqual(network);
  });
});

describe('a curl command', () => {
  it('keeps what it is given out of the hands of the shell', () => {
    expect(curlOf('https://a.example/?q=$(x)', "k=a'b")).toBe(
      String.raw`curl -H 'Cookie: k=a'\''b' 'https://a.example/?q=$(x)'`,
    );
  });
});
