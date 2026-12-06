import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AppConfigService } from '../../../core/services/app-config.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { DbLogicalBackupComponent } from '../application/db-logical-backup.component';
import { GuestSpace } from './guest-space';

/**
 * A demo guest's own backups: dumps of their databases, streamed to them and
 * restored from a file, and copies of their volumes kept in their space. The
 * installation's backup storage is not theirs, so nothing here writes to it.
 */
@Component({
  selector: 'app-guest-backups',
  imports: [
    RouterLink,
    FlPageHeader,
    FlPanel,
    FlTable,
    FlAlert,
    FlEmptyState,
    FlLoadingState,
    DbLogicalBackupComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fl-page">
      <fl-page-header title="Backups" [breadcrumb]="crumbs">
        <span headerMeta>Kept in your space and counted in its disk</span>
      </fl-page-header>

      @if (space(); as s) {
        @if (s.applications.length === 0) {
          <fl-empty-state
            title="Nothing to back up yet"
            body="Deploy an application or a database; its dumps and copies show up here."
          />
        } @else {
          @for (app of s.applications; track app.id) {
            <app-db-logical-backup [appId]="app.id" [title]="app.name + ' · dump'" />
          }

          <fl-panel
            title="Volume copies"
            [count]="s.applications.length"
            data-testid="space-copies"
          >
            <div class="fl-table-wrap">
              <table flTable>
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col"><span class="sr-only">Copies</span></th>
                  </tr>
                </thead>
                <tbody>
                  @for (app of s.applications; track app.id) {
                    <tr>
                      <td>{{ app.name }}</td>
                      <td class="is-num">
                        <a
                          class="fl-link"
                          [routerLink]="['/apps/applications', app.id, 'snapshots']"
                          >Copies of its volume</a
                        >
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </fl-panel>
        }

        <fl-alert tone="info" title="Your backups stay in your space">
          A dump downloads to you; keep it to have a copy of your own. Volume copies sit beside the
          application and count in your disk. All of it goes with your space when the trial ends.
        </fl-alert>
      } @else if (failed()) {
        <fl-empty-state title="Your space could not be read" body="Try again in a moment." />
      } @else {
        <fl-loading-state />
      }
    </div>
  `,
})
export class GuestBackupsComponent {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).apiBaseUrl}/api/v1`;
  protected readonly crumbs = [{ label: 'Your space', link: '/space' }, { label: 'Backups' }];
  protected readonly space = signal<GuestSpace | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    this.http
      .get<GuestSpace | null>(`${this.base}/sandbox/space`)
      .pipe(catchError(() => of(null)))
      .subscribe((s) => (s ? this.space.set(s) : this.failed.set(true)));
  }
}
