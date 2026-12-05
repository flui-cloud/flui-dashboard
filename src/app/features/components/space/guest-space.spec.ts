import { cpuMillis, mebibytes, spaceMeters, whereItRuns } from './guest-space';

describe('guest space', () => {
  it('reads Kubernetes quantities', () => {
    expect(cpuMillis('2')).toBe(2000);
    expect(cpuMillis('250m')).toBe(250);
    expect(mebibytes('3Gi')).toBe(3072);
    expect(mebibytes('128Mi')).toBe(128);
    expect(mebibytes('134217728')).toBe(128);
  });

  it('draws one bar per limit, and says when use is not known', () => {
    const meters = spaceMeters({
      cpu: { used: '500m', hard: '2' },
      memory: { used: '1Gi', hard: '4Gi' },
      storage: { used: null, hard: '5Gi' },
      pods: { used: '3', hard: '12' },
    });
    expect(meters.map((m) => [m.key, m.percent])).toEqual([
      ['cpu', 25],
      ['memory', 25],
      ['storage', 0],
      ['pods', 25],
    ]);
    expect(meters[0].aside).toBe('500m of 2 cores');
    expect(meters[1].aside).toBe('1 GiB of 4 GiB');
    expect(meters[2].aside).toBe('use not known · 5 GiB');
  });

  it('says where it runs by provider and region only', () => {
    expect(whereItRuns({ provider: 'hetzner', region: 'nbg1' })).toBe('Hetzner · nbg1');
    expect(whereItRuns({ provider: null, region: null })).toBeNull();
  });
});
