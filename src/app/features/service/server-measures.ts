import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ClusterMetricsLogsService } from '../../core/api/api/clusterMetricsLogs.service';
import { ServerMetricsHistoryDto } from '../../core/api/model/serverMetricsHistoryDto';
import { Span } from '../model/log.models';

const POINTS = 60;
const MEASURES = [
  { id: 'cpu', label: 'CPU', field: 'cpu_percent', high: 90, says: 'very busy' },
  { id: 'memory', label: 'Memory', field: 'memory_percent', high: 90, says: 'almost full' },
  { id: 'disk', label: 'Disk', field: 'disk_percent', high: 85, says: 'almost full' },
] as const;

export interface Lane {
  readonly id: string;
  readonly label: string;
  readonly now: number;
  readonly note: string | null;
  /** A line in a box of 600 by 40, one point of time after the other. */
  readonly line: string;
  readonly area: string;
}

/** CPU, memory and disk of one server, over the same time as its lines. */
@Injectable()
export class ServerMeasures {
  private readonly api = inject(ClusterMetricsLogsService);
  private readonly reporting = signal<readonly ServerMetricsHistoryDto[]>([]);
  private readonly names = signal<readonly string[]>([]);
  private readonly over = signal<Span | null>(null);
  private readonly alone = signal(false);
  private asked = 0;

  private readonly own = computed(() => {
    const servers = this.reporting();
    const named = servers.find((s) =>
      [s.instance, s.server_id].some((name) => !!name && this.names().includes(name)),
    );
    return named ?? (this.alone() && servers.length === 1 ? servers[0] : null);
  });
  /** The id it writes its lines under. */
  readonly id = computed(() => this.own()?.server_id || null);
  readonly failed = signal(false);

  readonly lanes = computed<Lane[]>(() => {
    const [over, own] = [this.over(), this.own()];
    if (!over || !own) return [];
    const [from, to] = [Date.parse(over.from), Date.parse(over.to)];
    return MEASURES.flatMap(({ id, label, field, high, says }) => {
      const points = own.data_points.flatMap((p) => {
        const value = p[field];
        return typeof value === 'number' ? [{ at: Date.parse(p.datetime), value }] : [];
      });
      if (!points.length) return [];
      const now = points.at(-1)!.value;
      const x = (at: number) => (((at - from) / (to - from)) * 600).toFixed(1);
      const y = (value: number) => (40 - Math.min(100, Math.max(0, value)) * 0.39).toFixed(1);
      const line = points.map((p) => `${x(p.at)},${y(p.value)}`).join(' ');
      return [
        {
          id,
          label,
          now: Math.round(now),
          note: now >= high ? says : null,
          line,
          area: `${x(points[0].at)},40 ${line} ${x(points.at(-1)!.at)},40`,
        },
      ];
    });
  });

  /** The only server of a cluster may be measured under another name. */
  async load(cluster: string, names: readonly string[], over: Span, alone = false): Promise<void> {
    const mine = ++this.asked;
    const seconds = (Date.parse(over.to) - Date.parse(over.from)) / 1_000;
    const step = `${Math.max(30, Math.ceil(seconds / POINTS))}s`;
    try {
      const { servers } = await firstValueFrom(
        this.api.serverMetricsControllerGetClusterMetricsHistory(cluster, over.from, over.to, step),
      );
      if (mine !== this.asked) return;
      this.failed.set(false);
      this.alone.set(alone);
      this.names.set(names);
      this.over.set(over);
      this.reporting.set(servers);
    } catch {
      if (mine !== this.asked) return;
      this.clear();
      this.failed.set(true);
    }
  }

  clear(): void {
    this.asked++;
    this.reporting.set([]);
  }
}
