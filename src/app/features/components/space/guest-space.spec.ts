import { cheapestOf, cpuMillis, mebibytes, spaceMeters, whereItRuns } from './guest-space';

describe('guest space', () => {
  it('reads Kubernetes quantities', () => {
    expect(cpuMillis('2')).toBe(2000);
    expect(cpuMillis('250m')).toBe(250);
    expect(mebibytes('3Gi')).toBe(3072);
    expect(mebibytes('128Mi')).toBe(128);
    expect(mebibytes('134217728')).toBe(128);
  });

  it('reads each limit as a share, with what is used of what', () => {
    const meters = spaceMeters({
      cpu: { used: '350m', hard: '1' },
      memory: { used: '840Mi', hard: '1Gi' },
      storage: { used: null, hard: '10Gi' },
      pods: { used: '3', hard: '12' },
    });
    expect(meters.map((m) => [m.key, m.value, m.warning])).toEqual([
      ['cpu', '35.0%', false],
      ['memory', '82.0%', true],
      ['storage', '—', false],
      ['pods', '3 of 12', false],
    ]);
    expect(meters[0].caption).toBe('350m of 1 core');
    expect(meters[1].caption).toBe('840 MiB of 1 GiB');
    expect(meters[2].caption).toBe('Use not known · limit 10 GiB');
    expect(meters[2].percent).toBeNull();
    expect(meters[3].percent).toBe(25);
  });

  it('counts nothing used as zero, not as unknown', () => {
    const [cpu] = spaceMeters({
      cpu: { used: '0', hard: '2' },
      memory: { used: '0', hard: '4Gi' },
      storage: { used: '0', hard: '5Gi' },
      pods: { used: '0', hard: '12' },
    });
    expect(cpu.value).toBe('0.0%');
    expect(cpu.caption).toBe('0m of 2 cores');
  });

  it('says where it runs by provider and region only', () => {
    expect(whereItRuns({ provider: 'hetzner', region: 'nbg1' })).toBe('Hetzner · nbg1');
    expect(whereItRuns({ provider: null, region: null })).toBeNull();
  });

  it('picks the cheapest priced option and ignores the unpriced ones', () => {
    const options = [
      { provider: 'ovh', monthlyNet: null },
      { provider: 'hetzner', monthlyNet: 7.49 },
      { provider: 'contabo', monthlyNet: 5.5 },
      { provider: 'scaleway', monthlyNet: 9.1 },
    ];
    expect(cheapestOf(options)?.provider).toBe('contabo');
    expect(cheapestOf([{ provider: 'ovh', monthlyNet: null }])).toBeNull();
    expect(cheapestOf([])).toBeNull();
  });
});
