import { liveRows, liveTotals, MetricsRow, TrafficRow } from './guest-live';

const metrics = (
  app_id: string,
  ready: number,
  desired: number,
  restarts: number,
  memory = 140_000_000,
): MetricsRow => ({
  app_id,
  cpu: { utilization_percent: 31 },
  memory: { usage_bytes: memory, limits_bytes: 256_000_000, utilization_percent: 54.7 },
  status: { replicas_desired: desired, replicas_ready: ready, restart_rate_1h: restarts },
});

describe('guest live readings', () => {
  const apps = [
    { id: 'a', name: 'notes' },
    { id: 'b', name: 'uptime' },
    { id: 'c', name: 'quiet' },
  ];
  const traffic: TrafficRow[] = [
    { app_id: 'a', requests_per_second: 2.8, server_error_percent: 0, p95_seconds: 0.123 },
    { app_id: 'b', requests_per_second: 0.4, server_error_percent: 1.5, p95_seconds: null },
  ];
  const readings = [metrics('a', 1, 1, 0), metrics('b', 0, 1, 2)];

  it('puts traffic and readings of each application side by side', () => {
    const rows = liveRows(apps, traffic, readings);
    expect(rows[0]).toEqual(
      jasmine.objectContaining({
        name: 'notes',
        status: { tone: 'success', label: 'Running' },
        rps: '2.8 /s',
        errors: '0.0%',
        p95: '123 ms',
        memoryCaption: '140 of 256 MB',
        restarts: 0,
      }),
    );
    expect(rows[1].status).toEqual({ tone: 'warning', label: 'Restarting' });
    expect(rows[2]).toEqual(
      jasmine.objectContaining({ status: { tone: 'neutral', label: 'No reading' }, rps: '—' }),
    );
  });

  it('adds up the space', () => {
    expect(liveTotals(traffic, readings)).toEqual({
      rps: '3.2 /s',
      errors: '1.5%',
      restarts: 2,
      copies: '1 of 2',
    });
    expect(liveTotals([], []).rps).toBe('—');
  });
});
