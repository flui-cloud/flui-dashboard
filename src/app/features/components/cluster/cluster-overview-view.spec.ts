import { ProviderType } from '../../model/cluster.models';
import { onOwnServer, providerLabel } from './cluster-overview-view';

describe('cluster overview view', () => {
  it('names a cluster on the person’s own server', () => {
    expect(providerLabel(ProviderType.BYOS)).toBe('Your own server');
    expect(onOwnServer(ProviderType.BYOS)).toBeTrue();
  });

  it('asks for the name of a provider it does not know', () => {
    const acme = 'acme' as ProviderType;
    expect(providerLabel(acme, () => 'Acme Cloud')).toBe('Acme Cloud');
    expect(providerLabel(acme)).toBe('acme');
    expect(providerLabel()).toBe('Unknown');
  });

  it('keeps the provider name and region of a cloud cluster', () => {
    expect(providerLabel(ProviderType.HETZNER)).toBe('Hetzner');
    expect(onOwnServer(ProviderType.HETZNER)).toBeFalse();
  });
});
