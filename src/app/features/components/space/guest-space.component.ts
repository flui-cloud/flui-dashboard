import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppConfigService } from '../../../core/services/app-config.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlUsageBar } from '../../../ui/patterns/usage-bar';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import { getStatusLabel, AppGroupView } from '../../model/application.models';
import { statusTone } from '../application/applications-list-rows';
import { statusToneOf } from '../dashboard/home-state';
import { GuestSpace, spaceMeters, whereItRuns } from './guest-space';

/**
 * A signed-in demo guest's own share of the shared cluster, in place of the
 * cluster pages: what the space may use and uses, the applications in it, and
 * where it runs by provider and region. Nothing about the machines under it.
 */
@Component({
  selector: 'app-guest-space',
  imports: [
    RouterLink,
    FlPageHeader,
    FlPanel,
    FlUsageBar,
    FlTable,
    FlStatus,
    FlButton,
    FlEmptyState,
    FlLoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fl-page-header title="Your space">
      @if (where(); as w) {
        <span headerMeta data-testid="space-where"
          >Runs on {{ w }}, on a cluster shared with other guests</span
        >
      }
      <a headerActions flButton="primary" routerLink="/apps/deploy/new">Deploy</a>
    </fl-page-header>

    @if (space(); as s) {
      <div class="fl-stack">
        <fl-panel title="What your space may use" data-testid="space-quota">
          <div class="flex flex-col gap-3">
            @for (m of meters(); track m.key) {
              <fl-usage-bar [label]="m.label" [percent]="m.percent" [aside]="m.aside" />
            }
          </div>
        </fl-panel>

        <fl-panel
          title="Your applications"
          [count]="s.applications.length"
          data-testid="space-apps"
        >
          @if (s.applications.length === 0) {
            <fl-empty-state
              title="Nothing deployed yet"
              body="Your first deploy starts your trial. Install something from the catalog, deploy a repository of yours, or use the command line or an agent."
              [compact]="true"
            >
              <a flButton="primary" routerLink="/apps/catalog">Open the catalog</a>
              <a flButton="ghost" routerLink="/apps/deploy/new">Deploy a repository</a>
            </fl-empty-state>
          } @else {
            <div class="fl-table-wrap">
              <table flTable density="dense">
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col" class="is-fit">Status</th>
                    <th scope="col" class="is-fit">Copies</th>
                    <th scope="col" class="is-fit">CPU</th>
                    <th scope="col" class="is-fit">Memory</th>
                  </tr>
                </thead>
                <tbody>
                  @for (app of s.applications; track app.id) {
                    <tr>
                      <td class="fl-cell-name">
                        <a class="fl-link" [routerLink]="['/apps/applications', app.id]">{{
                          app.name
                        }}</a>
                      </td>
                      <td class="is-fit">
                        <fl-status [tone]="toneOf(app.status)" [label]="labelOf(app.status)" />
                      </td>
                      <td class="is-fit">{{ app.replicas }}</td>
                      <td class="is-fit fl-mono">{{ app.cpuRequest ?? '—' }}</td>
                      <td class="is-fit fl-mono">{{ app.memoryRequest ?? '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </fl-panel>
      </div>
    } @else if (failed()) {
      <fl-empty-state title="Your space could not be read" body="Try again in a moment." />
    } @else {
      <fl-loading-state />
    }
  `,
})
export class GuestSpaceComponent {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);
  protected readonly sandbox = inject(SandboxService);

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
