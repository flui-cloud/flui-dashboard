import { atClusterProvider } from './backup-placement';

describe('atClusterProvider', () => {
  it('matches a destination at the provider of the cluster', () => {
    expect(atClusterProvider('Hetzner', 'hetzner_object_storage')).toBe(true);
    expect(atClusterProvider('hetzner', 'scaleway_object_storage')).toBe(false);
  });

  it('cannot place a cluster without storage of its own, nor an S3 endpoint', () => {
    expect(atClusterProvider('contabo', 'generic_s3')).toBe(false);
    expect(atClusterProvider(null, 'hetzner_object_storage')).toBe(false);
  });
});
