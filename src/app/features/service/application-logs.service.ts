import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal, computed } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';
import type { AppLogEntryDto } from '../../core/api/model/appLogEntryDto';
import type { AppLogVolumeResponseDto } from '../../core/api/model/appLogVolumeResponseDto';

export type { AppLogEntryDto };

export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'unknown';

// ─── Query / Filter state ─────────────────────────────────────────────────────

export const ALL_LOG_LEVELS = ['error', 'warn', 'info', 'debug', 'trace'] as const;

export const LOG_TIME_RANGES = [
  { label: 'Last 15 min', value: '15m', minutes: 15 },
  { label: 'Last 1 hour', value: '1h', minutes: 60 },
  { label: 'Last 4 hours', value: '4h', minutes: 240 },
  { label: 'Last 24 hours', value: '24h', minutes: 1440 },
  { label: 'Last 7 days', value: '7d', minutes: 10080 },
  { label: 'Custom', value: 'custom', minutes: 0 },
] as const;

export type LogTimeRangeValue = (typeof LOG_TIME_RANGES)[number]['value'];

export interface LogCustomRange {
  start: string;
  end: string;
}

export interface LogQueryParams {
  appId: string;
  level?: string;
  search?: string;
  tail?: number;
  start?: string;
  end?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function rangeToStep(start: string, end: string): string {
  const hours = (new Date(end).getTime() - new Date(start).getTime()) / 3_600_000;
  if (hours <= 1) return '5m';
  if (hours <= 6) return '15m';
  if (hours <= 24) return '1h';
  if (hours <= 72) return '1h';
  if (hours <= 168) return '1h';
  return '1d';
}

function presetToIso(rangeValue: LogTimeRangeValue): LogCustomRange {
  const now = new Date();
  const range = LOG_TIME_RANGES.find((r) => r.value === rangeValue);
  const minutes = range?.minutes ?? 60;
  return {
    start: new Date(now.getTime() - minutes * 60_000).toISOString(),
    end: now.toISOString(),
  };
}

// ─── Service ─────────────────────────────────────────────────────────────────

@Injectable({ providedIn: 'root' })
export class ApplicationLogsService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);
  private get basePath(): string {
    return this.appConfig.apiBaseUrl;
  }

  // ── Remote data ──────────────────────────────────────────────────────────
  private readonly _logs = signal<AppLogEntryDto[]>([]);
  private readonly _volume = signal<AppLogVolumeResponseDto | null>(null);
  private readonly _loading = signal(false);
  private readonly _volumeLoading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _queriedAt = signal<string | null>(null);

  readonly logs = this._logs.asReadonly();
  readonly volume = this._volume.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly volumeLoading = this._volumeLoading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly queriedAt = this._queriedAt.asReadonly();

  readonly levelCounts = computed(() => {
    const counts: Partial<Record<string, number>> = {};
    for (const entry of this._logs()) {
      const lvl = (entry.level ?? 'unknown').toLowerCase();
      counts[lvl] = (counts[lvl] ?? 0) + 1;
    }
    return counts;
  });

  /** Totals per level summed from the volume response (full range, not capped at 500) */
  readonly volumeLevelTotals = computed((): Partial<Record<string, number>> => {
    const vol = this._volume();
    if (!vol) return {};
    const totals: Partial<Record<string, number>> = {};
    for (const ls of vol.series) {
      totals[ls.level] = ls.series.reduce((sum, b) => sum + b.count, 0);
    }
    return totals;
  });

  // ── Query state ───────────────────────────────────────────────────────────
  private readonly _appContext = signal<{ appId: string } | null>(null);
  private readonly _search = signal('');
  private readonly _levelActive = signal<Record<string, boolean>>(
    Object.fromEntries(ALL_LOG_LEVELS.map((l) => [l, true])),
  );

  /**
   * The "outer" range: drives both the volume histogram and log queries.
   * Set by preset selector or explicit custom date picker.
   * Never overwritten by a brush drag.
   */
  private readonly _selectedRange = signal<LogTimeRangeValue>('1h');
  private readonly _customRange = signal<LogCustomRange | null>(null);

  /**
   * The "inner" range: set only by a brush drag on the histogram.
   * Used exclusively for log queries — the volume histogram always
   * reflects the outer range.
   * Cleared whenever the outer range changes.
   */
  private readonly _brushRange = signal<LogCustomRange | null>(null);

  // ── Public readonly state ─────────────────────────────────────────────────

  readonly selectedRange = this._selectedRange.asReadonly();
  readonly customRange = this._customRange.asReadonly();
  readonly brushRange = this._brushRange.asReadonly();
  readonly search = this._search.asReadonly();
  readonly levelActive = this._levelActive.asReadonly();

  readonly selectedRangeLabel = computed(
    () => LOG_TIME_RANGES.find((r) => r.value === this._selectedRange())?.label ?? '',
  );

  readonly customRangeLabel = computed(() => {
    const r = this._customRange();
    if (!r) return null;
    const fmt = (iso: string) =>
      new Date(iso).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    return `${fmt(r.start)} → ${fmt(r.end)}`;
  });

  /** The full outer range used for the volume histogram */
  readonly volumeIsoRange = computed((): LogCustomRange => {
    const preset = this._selectedRange();
    if (preset === 'custom') return this._customRange() ?? presetToIso('1h');
    return presetToIso(preset);
  });

  /** The effective range for log queries — brush sub-range if active, outer range otherwise */
  readonly logsIsoRange = computed((): LogCustomRange => {
    return this._brushRange() ?? this.volumeIsoRange();
  });

  readonly filteredLogs = computed(() => {
    const active = this._levelActive();
    return this._logs().filter((l) => {
      const lvl = (l.level ?? 'unknown').toLowerCase();
      return !!active[lvl];
    });
  });

  // ── Mutation helpers ──────────────────────────────────────────────────────

  /** Preset selector changed — reload both logs and volume */
  setPresetRange(value: LogTimeRangeValue) {
    this._selectedRange.set(value);
    this._customRange.set(null);
    this._brushRange.set(null);
    this._refreshAll();
  }

  /** Explicit custom date picker — reload both logs and volume */
  setCustomRange(range: LogCustomRange) {
    this._selectedRange.set('custom');
    this._customRange.set(range);
    this._brushRange.set(null);
    this._refreshAll();
  }

  /**
   * Brush drag on histogram — reload logs only on the sub-range.
   * Volume stays on the outer range (already loaded, shows full context).
   */
  setBrushRange(range: LogCustomRange) {
    this._brushRange.set(range);
    this._refreshLogs();
  }

  setSearch(term: string) {
    this._search.set(term);
    this._refreshLogs();
  }

  showLevels(levels: readonly string[]) {
    this._levelActive.set(Object.fromEntries(ALL_LOG_LEVELS.map((l) => [l, levels.includes(l)])));
    this._refreshLogs();
  }

  toggleLevel(level: string) {
    this._levelActive.update((m) => ({ ...m, [level]: !m[level] }));
    // Push the level filter down to Loki and re-query: the list is capped at 500 most-recent
    // lines (often dominated by INFO), so rare levels (e.g. a handful of ERRORs) fall outside
    // that window — a client-side filter alone would show an empty list despite the badge count.
    this._refreshLogs();
  }

  /** Active levels as a Loki filter, or undefined when all (no filter needed). */
  private _activeLevels(): string[] {
    const active = this._levelActive();
    return ALL_LOG_LEVELS.filter((l) => active[l]);
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  init(ctx: { appId: string }, range?: LogCustomRange) {
    this._appContext.set(ctx);
    if (range) {
      this._selectedRange.set('custom');
      this._customRange.set(range);
      this._brushRange.set(null);
    }
    this._refreshAll();
  }

  clear() {
    this.asked++;
    this._loading.set(false);
    this._logs.set([]);
    this._volume.set(null);
    this._error.set(null);
    this._queriedAt.set(null);
    this._appContext.set(null);
    this._selectedRange.set('1h');
    this._customRange.set(null);
    this._brushRange.set(null);
    this._search.set('');
    this._levelActive.set(Object.fromEntries(ALL_LOG_LEVELS.map((l) => [l, true])));
  }

  /** Public refresh (e.g. manual refresh button) — reloads logs on current range */
  refresh() {
    this._refreshAll();
  }

  // ── Private ───────────────────────────────────────────────────────────────

  /** Reload logs on the inner range + volume on the outer range */
  private _refreshAll() {
    const ctx = this._appContext();
    if (!ctx) return;
    const vRange = this.volumeIsoRange();
    const step = rangeToStep(vRange.start, vRange.end);
    // Volume (badges/histogram) always covers the full range & all levels — load it first.
    this._loadVolume(ctx.appId, vRange.start, vRange.end, step);
    this._refreshLogs();
  }

  /** Reload logs only (after brush/search/level changes — volume stays intact) */
  private _refreshLogs() {
    const ctx = this._appContext();
    if (!ctx) return;
    const levels = this._activeLevels();
    if (levels.length === 0) {
      this._logs.set([]);
      return;
    }
    // All levels on → no filter; a strict subset → push it to Loki so rare levels are fetched.
    const level = levels.length === ALL_LOG_LEVELS.length ? undefined : levels.join('|');
    const lRange = this.logsIsoRange();
    this._loadLogs({
      ...ctx,
      tail: 500,
      start: lRange.start,
      end: lRange.end,
      search: this._search() || undefined,
      level,
    });
  }

  private asked = 0;

  /** Only the answer to the last question is shown. */
  private async _loadLogs(params: LogQueryParams): Promise<void> {
    const mine = ++this.asked;
    this._loading.set(true);
    this._error.set(null);
    try {
      const response = await firstValueFrom(
        this.http.get<{ logs?: AppLogEntryDto[]; queried_at?: string }>(
          this.appLogsPath(params.appId),
          {
            params: this.queryParams({
              level: params.level,
              search: params.search,
              tail: params.tail ?? 500,
              start: params.start,
              end: params.end,
            }),
          },
        ),
      );
      if (mine !== this.asked) return;
      this._logs.set(response.logs ?? []);
      this._queriedAt.set(response.queried_at ?? null);
    } catch (err: any) {
      if (mine !== this.asked) return;
      this._error.set(err?.message ?? 'Failed to load logs');
      this._logs.set([]);
    } finally {
      if (mine === this.asked) this._loading.set(false);
    }
  }

  private async _loadVolume(
    appId: string,
    start: string,
    end: string,
    step?: string,
  ): Promise<void> {
    this._volumeLoading.set(true);
    try {
      const response = await firstValueFrom(
        this.http.get<AppLogVolumeResponseDto>(`${this.appLogsPath(appId)}/volume`, {
          params: this.queryParams({ start, end, step }),
        }),
      );
      this._volume.set(response);
    } catch {
      this._volume.set(null);
    } finally {
      this._volumeLoading.set(false);
    }
  }

  private appLogsPath(appId: string): string {
    return `${this.basePath}/api/v1/observability/applications/${encodeURIComponent(appId)}/logs`;
  }

  private queryParams(values: Record<string, string | number | undefined>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }
}
