import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { AppConfigService } from '../../../core/services/app-config.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlMetric, FlMetricStrip } from '../../../ui/patterns/metric-strip';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlStatus } from '../../../ui/primitives/status';

interface Counts {
  critical: number;
  high: number;
  medium: number;
  low: number;
  kev: number;
}

export interface SpaceVulnerabilities {
  feedGeneratedAt: string | null;
  summary: Counts & { notAssessed: number };
  images: Array<{
    component: string;
    image: string;
    assessed: boolean;
    counts: Counts & { fixable: number };
  }>;
}

function day(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Known vulnerabilities of the images a demo guest's applications run. */
@Component({
  selector: 'app-guest-security',
  imports: [
    FlPageHeader,
    FlMetricStrip,
    FlMetric,
    FlPanel,
    FlTable,
    FlStatus,
    FlAlert,
    FlEmptyState,
    FlLoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fl-page">
      <fl-page-header title="Security" [breadcrumb]="crumbs">
        <span headerMeta>Known vulnerabilities in the images your applications run</span>
        @if (report()?.feedGeneratedAt; as at) {
          <span headerMeta>Feed of {{ day(at) }}</span>
        }
      </fl-page-header>
      @if (report(); as r) {
        <fl-metric-strip aria-label="Vulnerabilities" data-testid="security-summary">
          <fl-metric
            label="Critical"
            [value]="r.summary.critical"
            [tone]="r.summary.critical > 0 ? 'warning' : 'success'"
            [caption]="r.summary.critical > 0 ? 'Update these first' : 'None known'"
          />
          <fl-metric
            label="High"
            [value]="r.summary.high"
            [tone]="r.summary.high > 0 ? 'warning' : 'default'"
            [caption]="
              r.summary.kev > 0
                ? r.summary.kev + ' exploited in the wild'
                : 'None exploited in the wild'
            "
          />
          <fl-metric label="Medium and low" [value]="r.summary.medium + r.summary.low" />
          <fl-metric
            label="Not assessed"
            [value]="r.summary.notAssessed"
            caption="Images built from your own source"
          />
        </fl-metric-strip>
        <fl-panel title="Images" [count]="r.images.length" data-testid="security-images">
          @if (r.images.length === 0) {
            <fl-empty-state
              title="No images yet"
              body="Deploy an application to see its image here."
              [compact]="true"
            />
          } @else {
            <div class="fl-table-wrap">
              <table flTable>
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col">Image</th>
                    <th scope="col">Assessment</th>
                    <th scope="col" class="is-num">Critical</th>
                    <th scope="col" class="is-num">High</th>
                    <th scope="col" class="is-num">Medium</th>
                    <th scope="col" class="is-num">Low</th>
                    <th scope="col" class="is-num">With a fix</th>
                  </tr>
                </thead>
                <tbody>
                  @for (i of r.images; track i.image + i.component) {
                    <tr>
                      <td>{{ i.component }}</td>
                      <td>
                        <span class="fl-mono">{{ i.image }}</span>
                      </td>
                      <td>
                        @if (i.assessed) {
                          <fl-status tone="success" label="Assessed" />
                        } @else {
                          <fl-status tone="neutral" label="Not assessed" />
                        }
                      </td>
                      <td class="is-num">{{ i.assessed ? i.counts.critical : '—' }}</td>
                      <td class="is-num">{{ i.assessed ? i.counts.high : '—' }}</td>
                      <td class="is-num">{{ i.assessed ? i.counts.medium : '—' }}</td>
                      <td class="is-num">{{ i.assessed ? i.counts.low : '—' }}</td>
                      <td class="is-num">{{ i.assessed ? i.counts.fixable : '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </fl-panel>
        @if (r.summary.notAssessed > 0) {
          <fl-alert tone="info" title="Images you build are not assessed here">
            The feed covers the images of the catalog and of the platform. An image built from your
            own source is checked when you run Flui yourself and scan it in your own pipeline.
          </fl-alert>
        }
      } @else if (failed()) {
        <fl-empty-state title="Vulnerabilities could not be read" body="Try again in a moment." />
      } @else {
        <fl-loading-state />
      }
    </div>
  `,
})
export class GuestSecurityComponent {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).apiBaseUrl}/api/v1`;
  protected readonly crumbs = [{ label: 'Your space', link: '/space' }, { label: 'Security' }];
  protected readonly day = day;
  protected readonly report = signal<SpaceVulnerabilities | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    this.http
      .get<SpaceVulnerabilities | null>(`${this.base}/sandbox/space/vulnerabilities`)
      .pipe(catchError(() => of(null)))
      .subscribe((r) => (r ? this.report.set(r) : this.failed.set(true)));
  }
}
