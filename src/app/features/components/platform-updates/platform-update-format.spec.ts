import { phaseClusterLine } from './platform-update-format';

describe('phaseClusterLine', () => {
  const base = { clusterId: 'w1', clusterName: 'work-1', clusterType: 'workload' };

  it('names the cluster and its status, with what moved on it', () => {
    expect(phaseClusterLine({ ...base, status: 'pending' })).toBe('work-1: pending');
    expect(
      phaseClusterLine({
        ...base,
        status: 'done',
        changes: ['cert-manager v1.17.1 → v1.21.3', 'Hetzner DNS webhook v0.6.7 → v0.9.1'],
      }),
    ).toBe('work-1: done (cert-manager v1.17.1 → v1.21.3, Hetzner DNS webhook v0.6.7 → v0.9.1)');
  });

  it('says why a cluster was skipped', () => {
    expect(
      phaseClusterLine({
        ...base,
        status: 'skipped',
        note: 'Deleted while the update ran; there is nothing left to update on it.',
      }),
    ).toBe(
      'work-1: skipped (Deleted while the update ran; there is nothing left to update on it.)',
    );
  });
});
