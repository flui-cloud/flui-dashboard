import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApplicationMetricsService } from '../../core/api/api/applicationMetrics.service';
import { ApplicationTrafficService } from '../../core/api/api/applicationTraffic.service';
import { Point } from './usual';

const DAY_MS = 24 * 60 * 60_000;
const STEP = '5m';

export type AppMeasure = 'speed' | 'errors' | 'cpu' | 'memory';

/** A day of one application, so that what is usual for it can be told from what is not. */
@Injectable()
export class AppMeasures {
  private readonly traffic = inject(ApplicationTrafficService);
  private readonly metrics = inject(ApplicationMetricsService);
  private readonly found = signal<Partial<Record<AppMeasure, Point[]>>>({});

  readonly points = this.found.asReadonly();
  readonly ready = signal(false);
  private wanted = '';

  async load(id: string): Promise<void> {
    if (this.wanted !== id) {
      this.found.set({});
      this.ready.set(false);
    }
    this.wanted = id;
    const end = Date.now();
    const from = new Date(end - DAY_MS).toISOString();
    const to = new Date(end).toISOString();
    const [traffic, metrics] = await Promise.allSettled([
      firstValueFrom(
        this.traffic.applicationTrafficControllerGetAppTrafficHistory(
          id,
          from,
          to,
          undefined,
          STEP,
        ),
      ),
      firstValueFrom(
        this.metrics.applicationMetricsControllerGetAppMetricsHistory(id, from, to, STEP),
      ),
    ]);
    if (this.wanted !== id) return;
    const next: Partial<Record<AppMeasure, Point[]>> = {};
    if (traffic.status === 'fulfilled' && traffic.value.is_routable) {
      const all = traffic.value.data_points.map((p) => ({ ...p, at: Date.parse(p.timestamp) }));
      next.speed = all.map((p) => ({ at: p.at, value: p.p95_seconds }));
      next.errors = all.map((p) => ({
        at: p.at,
        value: p.requests_per_second ? ((p.rate_5xx ?? 0) / p.requests_per_second) * 100 : null,
      }));
    }
    if (metrics.status === 'fulfilled') {
      const all = metrics.value.data_points.map((p) => ({ ...p, at: Date.parse(p.datetime) }));
      next.cpu = all.map((p) => ({ at: p.at, value: p.cpu_utilization_percent ?? null }));
      next.memory = all.map((p) => ({ at: p.at, value: p.memory_utilization_percent ?? null }));
    }
    for (const key of Object.keys(next) as AppMeasure[]) {
      if (!next[key]?.some((p) => p.value !== null)) delete next[key];
    }
    if (traffic.status === 'fulfilled' || metrics.status === 'fulfilled') this.found.set(next);
    this.ready.set(true);
  }
}
