import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AppConfigService } from '../../../core/services/app-config.service';
import { FlMetric, FlMetricStrip } from '../../../ui/patterns/metric-strip';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlUsageBar } from '../../../ui/patterns/usage-bar';
import { FlStatus } from '../../../ui/primitives/status';
import { GuestSpace } from './guest-space';
import { LiveRow, LiveTotals, MetricsRow, TrafficRow, liveRows, liveTotals } from './guest-live';

const REFRESH_MS = 15_000;

/** A demo guest's applications right now: traffic, errors, memory and restarts. Nothing else of the cluster. */
@Component({
  selector: 'app-guest-live',
  imports: [
    RouterLink,
    FlPageHeader,
    FlMetricStrip,
    FlMetric,
    FlPanel,
    FlTable,
    FlUsageBar,
    FlStatus,
    FlEmptyState,
    FlLoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fl-page">
      <fl-page-header title="Live" [breadcrumb]="crumbs">
        <span headerMeta>Your applications right now · refreshes every 15 s</span>
      </fl-page-header>
      @if (totals(); as t) {
        <fl-metric-strip aria-label="Right now" data-testid="live-totals">
          <fl-metric label="Requests" [value]="t.rps" caption="All your applications" />
          <fl-metric
            label="Server errors"
            [value]="t.errors"
            caption="Worst application, last 10 minutes"
          />
          <fl-metric
            label="Restarts"
            [value]="t.restarts"
            caption="Last hour"
            [tone]="t.restarts > 0 ? 'warning' : 'default'"
          />
          <fl-metric label="Copies ready" [value]="t.copies" caption="Across your applications" />
        </fl-metric-strip>
        <fl-panel title="Applications" [count]="rows().length" data-testid="live-apps">
          @if (rows().length === 0) {
            <fl-empty-state
              title="Nothing running yet"
              body="Deploy an application to see it here."
              [compact]="true"
            />
          } @else {
            <div class="fl-table-wrap">
              <table flTable>
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col">Status</th>
                    <th scope="col" class="is-num">Req/s</th>
                    <th scope="col" class="is-num">5xx</th>
                    <th scope="col" class="is-num">p95</th>
                    <th scope="col">CPU</th>
                    <th scope="col">Memory</th>
                    <th scope="col" class="is-num">Restarts, 1 h</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of rows(); track row.id) {
                    <tr>
                      <td>
                        <a class="fl-link" [routerLink]="['/apps/applications', row.id]">{{
                          row.name
                        }}</a>
                      </td>
                      <td><fl-status [tone]="row.status.tone" [label]="row.status.label" /></td>
                      <td class="is-num">{{ row.rps }}</td>
                      <td class="is-num">{{ row.errors }}</td>
                      <td class="is-num">{{ row.p95 }}</td>
                      <td>
                        @if (row.cpu !== null) {
                          <fl-usage-bar [percent]="row.cpu" label="CPU" aside="of its limit" />
                        } @else {
                          —
                        }
                      </td>
                      <td>
                        @if (row.memory !== null) {
                          <fl-usage-bar
                            [percent]="row.memory"
                            label="Memory"
                            [aside]="row.memoryCaption"
                          />
                        } @else {
                          —
                        }
                      </td>
                      <td class="is-num">{{ row.restarts }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </fl-panel>
      } @else if (failed()) {
        <fl-empty-state title="Live readings could not be read" body="Try again in a moment." />
      } @else {
        <fl-loading-state />
      }
    </div>
  `,
})
export class GuestLiveComponent {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).apiBaseUrl}/api/v1`;
  protected readonly crumbs = [{ label: 'Your space', link: '/space' }, { label: 'Live' }];

  protected readonly rows = signal<LiveRow[]>([]);
  protected readonly totals = signal<LiveTotals | null>(null);
  protected readonly failed = signal(false);
  protected readonly empty = computed(() => this.rows().length === 0);

  constructor() {
    timer(0, REFRESH_MS)
      .pipe(
        switchMap(() => this.http.get<GuestSpace | null>(`${this.base}/sandbox/space`)),
        switchMap((space) => {
          if (!space?.clusterId) return of(null);
          const cluster = encodeURIComponent(space.clusterId);
          return forkJoin({
            space: of(space),
            traffic: this.http
              .get<{ applications: TrafficRow[] }>(
                `${this.base}/observability/clusters/${cluster}/traffic`,
              )
              .pipe(catchError(() => of({ applications: [] as TrafficRow[] }))),
            metrics: this.http
              .get<{ applications: MetricsRow[] }>(
                `${this.base}/observability/clusters/${cluster}/applications/metrics`,
              )
              .pipe(catchError(() => of({ applications: [] as MetricsRow[] }))),
          });
        }),
        catchError(() => of(undefined)),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((reading) => {
        if (reading === undefined) {
          this.failed.set(true);
          return;
        }
        const traffic = reading?.traffic.applications ?? [];
        const metrics = reading?.metrics.applications ?? [];
        this.rows.set(liveRows(reading?.space.applications ?? [], traffic, metrics));
        this.totals.set(liveTotals(traffic, metrics));
      });
  }
}
