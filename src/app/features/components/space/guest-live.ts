import { StatusTone } from '../../../ui/primitives/status';

/** `GET /observability/clusters/:id/traffic`, one row per application the caller reads. */
export interface TrafficRow {
  app_id: string;
  requests_per_second: number | null;
  server_error_percent: number | null;
  p95_seconds: number | null;
}

/** The part of `GET /observability/clusters/:id/applications/metrics` this page reads. */
export interface MetricsRow {
  app_id: string;
  cpu: { utilization_percent: number | null };
  memory: {
    usage_bytes: number | null;
    limits_bytes: number | null;
    utilization_percent: number | null;
  };
  status: {
    replicas_desired: number | null;
    replicas_ready: number | null;
    restart_rate_1h: number | null;
  };
}

export interface LiveRow {
  id: string;
  name: string;
  status: { tone: StatusTone; label: string };
  rps: string;
  errors: string;
  p95: string;
  cpu: number | null;
  memory: number | null;
  memoryCaption: string;
  restarts: number;
}

export interface LiveTotals {
  rps: string;
  errors: string;
  restarts: number;
  copies: string;
}

const MB = 1_000_000;
const rate = (n: number | null): string => (n === null ? '—' : `${n.toFixed(1)} /s`);
const share = (n: number | null): string => (n === null ? '—' : `${n.toFixed(1)}%`);

function statusOf(m: MetricsRow | undefined): LiveRow['status'] {
  const desired = m?.status.replicas_desired ?? null;
  const ready = m?.status.replicas_ready ?? null;
  if (desired === null || ready === null) return { tone: 'neutral', label: 'No reading' };
  if (desired === 0) return { tone: 'neutral', label: 'Stopped' };
  if (ready >= desired) return { tone: 'success', label: 'Running' };
  if ((m?.status.restart_rate_1h ?? 0) > 0) return { tone: 'warning', label: 'Restarting' };
  return { tone: 'progress', label: 'Starting' };
}

/** One row per application of the space, its traffic and its readings side by side. */
export function liveRows(
  apps: ReadonlyArray<{ id: string; name: string }>,
  traffic: readonly TrafficRow[],
  metrics: readonly MetricsRow[],
): LiveRow[] {
  const t = new Map(traffic.map((r) => [r.app_id, r]));
  const m = new Map(metrics.map((r) => [r.app_id, r]));
  return apps.map((app) => {
    const tr = t.get(app.id);
    const mr = m.get(app.id);
    const used = mr?.memory.usage_bytes ?? null;
    const limit = mr?.memory.limits_bytes ?? null;
    return {
      id: app.id,
      name: app.name,
      status: statusOf(mr),
      rps: rate(tr?.requests_per_second ?? null),
      errors: share(tr?.server_error_percent ?? null),
      p95: tr?.p95_seconds == null ? '—' : `${Math.round(tr.p95_seconds * 1000)} ms`,
      cpu: mr?.cpu.utilization_percent ?? null,
      memory: mr?.memory.utilization_percent ?? null,
      memoryCaption:
        used === null
          ? '—'
          : `${Math.round(used / MB)}${limit ? ` of ${Math.round(limit / MB)}` : ''} MB`,
      restarts: Math.round(mr?.status.restart_rate_1h ?? 0),
    };
  });
}

export function liveTotals(
  traffic: readonly TrafficRow[],
  metrics: readonly MetricsRow[],
): LiveTotals {
  const rps = traffic.reduce((sum, r) => sum + (r.requests_per_second ?? 0), 0);
  const worst = traffic.reduce<number | null>(
    (max, r) =>
      r.server_error_percent === null ? max : Math.max(max ?? 0, r.server_error_percent),
    null,
  );
  const ready = metrics.reduce((sum, r) => sum + (r.status.replicas_ready ?? 0), 0);
  const desired = metrics.reduce((sum, r) => sum + (r.status.replicas_desired ?? 0), 0);
  return {
    rps: rate(traffic.length ? rps : null),
    errors: share(worst),
    restarts: metrics.reduce((sum, r) => sum + Math.round(r.status.restart_rate_1h ?? 0), 0),
    copies: `${ready} of ${desired}`,
  };
}
