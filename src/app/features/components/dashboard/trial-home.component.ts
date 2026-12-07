import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AppConfigService } from '../../../core/services/app-config.service';
import { CurrentSurfaceService } from '../../../core/services/current-surface.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { StatTileData } from '../../../shared/components/charts/chart.models';
import { FlLineChart } from '../../../ui/patterns/chart';
import { FlMetric, FlMetricStrip } from '../../../ui/patterns/metric-strip';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import { AppGroupView, getStatusLabel } from '../../model/application.models';
import { ApplicationService } from '../../service/application.service';
import { statusTone } from '../application/applications-list-rows';
import { GuestSpace, spaceMeters } from '../space/guest-space';
import { DashboardSurfaceRevision } from './dashboard-surface';
import { GuestAppReading, appTiles, copiesOf, historyRange, primaryOf } from './guest-home';
import {
  buildGuestHomeSurface,
  guestHomeContent,
  GuestHomeSurfaceInput,
} from './guest-home-surface';
import { statusToneOf } from './home-state';
import { TrialAsideComponent } from './trial-aside.component';
import { TrialFirstStepsComponent } from './trial-first-steps.component';
import { CHARTED_APPS, trialMeter } from './trial-home';

const REFRESH_MS = 60_000;
const WINDOW = '3h' as const;

/**
 * The first screen of a signed-in guest in a trial: their space at a glance,
 * the charts of their own applications, or the way to the first one, and what
 * the same would cost on a server of their own. Nothing of the installation.
 */
@Component({
  selector: 'app-trial-home',
  imports: [
    RouterLink,
    FlLineChart,
    FlMetricStrip,
    FlMetric,
    FlPanel,
    FlTable,
    FlButton,
    FlStatus,
    TrialFirstStepsComponent,
    TrialAsideComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fl-stack' },
  template: `
    <div class="fl-stack" data-testid="trial-home">
      <fl-metric-strip aria-label="Your space at a glance" data-testid="trial-glance">
        <fl-metric
          label="Applications"
          [value]="'' + ownApps().length"
          [caption]="runningCaption()"
        />
        @for (m of meters(); track m.key) {
          <fl-metric
            [label]="m.label"
            [value]="m.value"
            [caption]="m.caption"
            [tone]="m.warning ? 'warning' : 'default'"
            [percent]="m.percent"
          />
        }
        @if (trial(); as t) {
          <fl-metric
            label="Trial"
            [value]="t.value"
            [caption]="t.caption"
            [tone]="t.warning ? 'warning' : 'default'"
            [percent]="t.percent"
          />
        }
      </fl-metric-strip>

      <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
        <div class="fl-stack min-w-0 lg:col-span-2">
          @if (ownApps().length === 0) {
            <app-trial-first-steps />
          } @else {
            @for (app of charted(); track app.id) {
              <fl-panel [title]="app.name" data-testid="trial-app-charts">
                <ng-container panelActions>
                  <fl-status [tone]="toneOf(app.status)" [label]="labelOf(app.status)" />
                  @if (copiesOf(app.id); as copies) {
                    <span class="fl-toolbar__info">{{ copies }} copies ready</span>
                  }
                  <a flButton="ghost" size="sm" [routerLink]="['/apps/recap', app.groupId]"
                    >Details</a
                  >
                  @if (app.url) {
                    <a flButton size="sm" [href]="app.url" target="_blank" rel="noopener"
                      >Open it</a
                    >
                  }
                </ng-container>
                <div class="fl-util-grid">
                  @for (tile of tilesOf(app.id); track tile.label) {
                    <figure class="fl-util">
                      <figcaption class="fl-util__head">
                        <span class="fl-util__label">{{ tile.label }}</span>
                        <span class="fl-util__value">{{ tile.value }}{{ tile.unit }}</span>
                      </figcaption>
                      @if (tile.spark && tile.spark.length > 1) {
                        <fl-line-chart
                          [compact]="true"
                          [series]="[{ label: tile.label, points: tile.spark }]"
                          [max]="scaleOf(tile)"
                          [xLabels]="['−' + window, 'Now']"
                          [reading]="tile.label + ' ' + tile.value + (tile.unit ?? '') + ' now'"
                        />
                      }
                      <span class="fl-util__caption" [title]="tile.deltaHint ?? ''">
                        {{ tile.footnote }}{{ tile.delta ? ' · ' + tile.delta : '' }}
                      </span>
                    </figure>
                  }
                </div>
              </fl-panel>
            }
            @if (ownApps().length > charted().length) {
              <fl-panel
                title="All your applications"
                [count]="ownApps().length"
                data-testid="guest-own-apps"
              >
                <div class="fl-table-wrap">
                  <table flTable density="dense">
                    <thead>
                      <tr>
                        <th scope="col">Application</th>
                        <th scope="col" class="is-fit">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (own of ownApps(); track own.id) {
                        <tr>
                          <td class="fl-cell-name">
                            <a class="fl-link" [routerLink]="['/apps/recap', own.groupId]">{{
                              own.name
                            }}</a>
                          </td>
                          <td class="is-fit">
                            <fl-status [tone]="toneOf(own.status)" [label]="labelOf(own.status)" />
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </fl-panel>
            }
          }
        </div>

        <app-trial-aside />
      </div>
    </div>
  `,
})
export class TrialHomeComponent implements OnInit {
  private readonly sandbox = inject(SandboxService);
  private readonly applications = inject(ApplicationService);
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).apiBaseUrl}/api/v1`;
  private readonly currentSurface = inject(CurrentSurfaceService);
  private readonly surfaceRevision = new DashboardSurfaceRevision();

  protected readonly window = WINDOW;

  private readonly loaded = signal(false);
  private readonly space = signal<GuestSpace | null>(null);
  private readonly readings = signal<Record<string, GuestAppReading>>({});

  protected readonly ownApps = computed(() =>
    this.applications.applicationGroups().map((group: AppGroupView) => {
      const primary = primaryOf(group);
      return {
        id: primary?.id ?? group.id,
        groupId: group.id,
        name: group.name,
        status: String(group.status),
        url: group.url ?? primary?.url ?? null,
      };
    }),
  );
  protected readonly charted = computed(() => this.ownApps().slice(0, CHARTED_APPS));
  protected readonly runningCaption = computed(() => {
    const apps = this.ownApps();
    if (apps.length === 0) return 'Nothing deployed yet';
    const running = apps.filter((a) => a.status === 'running').length;
    return `${running} running`;
  });
  protected readonly meters = computed(() => {
    const s = this.space();
    return s ? spaceMeters(s.quota).filter((m) => m.key !== 'pods') : [];
  });
  protected readonly trial = computed(() => trialMeter(this.sandbox.trial()));

  private readonly surfaceInput = computed<GuestHomeSurfaceInput>(() => ({
    loading: !this.loaded(),
    showcase: [],
    hasArea: this.sandbox.hasArea(),
    visitor: false,
    ownApps: this.ownApps(),
    workloadTtlHours: this.sandbox.workloadTtlHours(),
    quota: this.sandbox.quota(),
    areas: this.sandbox.areas(),
    exploreText: '',
    installText: 'To keep what you build, install Flui on your own server.',
    installWays: [],
  }));

  constructor() {
    this.http
      .get<GuestSpace | null>(`${this.base}/sandbox/space`)
      .pipe(catchError(() => of(null)))
      .subscribe((s) => this.space.set(s));

    effect(() => {
      const input = this.surfaceInput();
      this.currentSurface.set(
        buildGuestHomeSurface(input, {
          revision: this.surfaceRevision.next(guestHomeContent(input)),
          generatedAt: new Date().toISOString(),
        }),
      );
    });
    const asked = computed(() =>
      this.charted()
        .map((a) => a.id)
        .join(','),
    );
    effect(() => {
      asked();
      untracked(() => this.read());
    });
    const timer = setInterval(() => this.read(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    void this.applications.loadApplications().finally(() => this.loaded.set(true));
  }

  protected scaleOf(tile: StatTileData): number {
    if (tile.unit === '%') return 100;
    const peak = Math.max(...(tile.spark ?? [0]));
    return peak > 0 ? peak * 1.2 : 1;
  }

  protected toneOf(status: string): StatusTone {
    return statusToneOf(statusTone(status));
  }

  protected labelOf(status: string): string {
    return getStatusLabel(status as AppGroupView['status']);
  }

  protected tilesOf(appId: string): StatTileData[] {
    return appTiles(this.readings()[appId]);
  }

  protected copiesOf(appId: string): string | null {
    return copiesOf(this.readings()[appId]);
  }

  private read(): void {
    const params = historyRange(WINDOW);
    for (const app of this.charted()) {
      const base = `${this.base}/observability/applications/${app.id}`;
      forkJoin({
        history: this.http
          .get<Record<string, unknown>>(`${base}/metrics/history`, { params })
          .pipe(catchError(() => of(null))),
        traffic: this.http
          .get<Record<string, unknown>>(`${base}/traffic/history`, { params })
          .pipe(catchError(() => of(null))),
      }).subscribe((reading) => this.readings.update((all) => ({ ...all, [app.id]: reading })));
    }
  }
}
