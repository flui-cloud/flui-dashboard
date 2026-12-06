import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppConfigService } from '../../../core/services/app-config.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { INSTALL_FLUI_URL } from '../../../core/utils/install-flui';
import { FlKeyValue, FlKvItem } from '../../../ui/patterns/key-value';
import { FlMetric, FlMetricStrip } from '../../../ui/patterns/metric-strip';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import { AppGroupView, getStatusLabel } from '../../model/application.models';
import { statusTone } from '../application/applications-list-rows';
import { statusToneOf } from '../dashboard/home-state';
import { GuestSpace, spaceMeters, whereItRuns } from './guest-space';

function day(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * A signed-in demo guest's own share of the shared cluster, in place of the
 * cluster pages: what the space may use and uses, the applications in it, the
 * trial, and where it runs by provider and region. Nothing about the machines.
 */
@Component({
  selector: 'app-guest-space',
  imports: [
    RouterLink,
    FlPageHeader,
    FlPanel,
    FlMetricStrip,
    FlMetric,
    FlKeyValue,
    FlKvItem,
    FlTable,
    FlStatus,
    FlButton,
    FlEmptyState,
    FlLoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fl-page">
      <fl-page-header title="Your space">
        @if (space()?.hasArea) {
          <fl-status headerStatus tone="success" label="Running" />
        }
        @if (where(); as w) {
          <span headerMeta data-testid="space-where">{{ w }}</span>
        }
        @if (space()) {
          <span headerMeta>On a cluster shared with other guests</span>
        }
        <a headerActions flButton routerLink="/space/export">Export</a>
        <a headerActions flButton="primary" routerLink="/apps/deploy/new">Deploy</a>
      </fl-page-header>

      @if (space(); as s) {
        <fl-metric-strip aria-label="What your space uses" data-testid="space-quota">
          @for (m of meters(); track m.key) {
            <fl-metric
              [label]="m.label"
              [value]="m.value"
              [caption]="m.warning ? 'Above 80% · ' + m.caption : m.caption"
              [tone]="m.warning ? 'warning' : 'default'"
              [percent]="m.percent"
            />
          }
        </fl-metric-strip>

        <fl-panel title="Applications" [count]="s.applications.length" data-testid="space-apps">
          <a panelActions flButton size="sm" routerLink="/apps/catalog">Open the catalog</a>
          @if (s.applications.length === 0) {
            <fl-empty-state
              title="Nothing deployed yet"
              body="Your first deploy starts your trial. Install something from the catalog, deploy a repository of yours, or use the command line or an agent."
              [compact]="true"
            >
              <a flButton="primary" routerLink="/apps/catalog">Open the catalog</a>
              <a flButton routerLink="/apps/deploy/new">Deploy a repository</a>
            </fl-empty-state>
          } @else {
            <div class="fl-table-wrap">
              <table flTable>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Status</th>
                    <th scope="col" class="is-num">Copies</th>
                    <th scope="col" class="is-num">CPU</th>
                    <th scope="col" class="is-num">Memory</th>
                  </tr>
                </thead>
                <tbody>
                  @for (app of s.applications; track app.id) {
                    <tr>
                      <td>
                        <a class="fl-link" [routerLink]="['/apps/applications', app.id]">{{
                          app.name
                        }}</a>
                      </td>
                      <td>
                        <fl-status [tone]="toneOf(app.status)" [label]="labelOf(app.status)" />
                      </td>
                      <td class="is-num">{{ app.replicas }}</td>
                      <td class="is-num">{{ app.cpuRequest ?? '—' }}</td>
                      <td class="is-num">{{ app.memoryRequest ?? '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </fl-panel>

        <div class="fl-grid-2">
          <fl-panel title="Trial" data-testid="space-trial">
            @if (sandbox.trial(); as t) {
              <fl-key-value>
                <fl-kv-item key="Started">{{
                  t.startedAt ? day(t.startedAt) : 'At your first deploy'
                }}</fl-kv-item>
                <fl-kv-item key="Ends">{{
                  t.endsAt
                    ? day(t.endsAt) + ' · ' + t.daysLeft + ' days left'
                    : t.days + ' days after it starts'
                }}</fl-kv-item>
                <fl-kv-item key="Length">{{
                  t.days + ' days' + (t.cohort === 'early' ? ', early access' : '')
                }}</fl-kv-item>
                <fl-kv-item key="At the end"
                  >Applications stop. Their data is kept for a while.</fl-kv-item
                >
              </fl-key-value>
            } @else {
              <p class="m-0 text-fl-body-sm text-fl-ink-muted">
                Your applications stay while you use them.
              </p>
            }
          </fl-panel>
          <fl-panel title="Keep what you build">
            <div class="flex flex-col gap-3">
              <p class="m-0 text-fl-body-sm text-fl-ink-secondary">
                Export your applications and data, then deploy them on your own Flui. Flui is free
                and open source.
              </p>
              <div class="flex flex-wrap gap-2">
                <a flButton routerLink="/space/export">Export</a>
                <a flButton="ghost" [href]="installUrl" target="_blank" rel="noopener"
                  >Install Flui</a
                >
              </div>
            </div>
          </fl-panel>
        </div>
      } @else if (failed()) {
        <fl-empty-state title="Your space could not be read" body="Try again in a moment." />
      } @else {
        <fl-loading-state />
      }
    </div>
  `,
})
export class GuestSpaceComponent {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);
  protected readonly sandbox = inject(SandboxService);
  protected readonly installUrl = INSTALL_FLUI_URL;
  protected readonly day = day;

  protected readonly space = signal<GuestSpace | null>(null);
  protected readonly failed = signal(false);
  protected readonly meters = computed(() => {
    const s = this.space();
    return s ? spaceMeters(s.quota) : [];
  });
  protected readonly where = computed(() => {
    const s = this.space();
    return s ? whereItRuns(s) : null;
  });

  constructor() {
    this.http
      .get<GuestSpace | null>(`${this.appConfig.apiBaseUrl}/api/v1/sandbox/space`)
      .subscribe({
        next: (s) => (s ? this.space.set(s) : this.failed.set(true)),
        error: () => this.failed.set(true),
      });
  }

  protected toneOf(status: string): StatusTone {
    return statusToneOf(statusTone(status));
  }

  protected labelOf(status: string): string {
    return getStatusLabel(status as AppGroupView['status']);
  }
}
