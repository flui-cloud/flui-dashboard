import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { AppConfigService } from '../../../core/services/app-config.service';
import { INSTALL_FLUI_URL } from '../../../core/utils/install-flui';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { DbLogicalBackupComponent } from '../application/db-logical-backup.component';
import {
  ExportEntry,
  ExportedApp,
  ExportedVariables,
  exportEntry,
  exportNotes,
  howBack,
} from './guest-export';
import { GuestSpace } from './guest-space';

/**
 * What a demo guest takes to a Flui of their own: where each application comes
 * from, its variables (secrets by name only), and a dump of each database. An
 * export copies; it changes nothing in the space.
 */
@Component({
  selector: 'app-guest-export',
  imports: [
    FlPageHeader,
    FlPanel,
    FlTable,
    FlAlert,
    FlButton,
    FlEmptyState,
    FlLoadingState,
    DbLogicalBackupComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fl-page">
      <fl-page-header title="Export" [breadcrumb]="crumbs">
        <span headerMeta>Take your applications and their data to a Flui of your own</span>
        @if (entries()?.length) {
          <button headerActions flButton="primary" type="button" (click)="download()">
            Download export notes
          </button>
        }
      </fl-page-header>

      @if (entries(); as list) {
        @if (list.length === 0) {
          <fl-empty-state title="Nothing to export yet" body="Deploy an application first." />
        } @else {
          <fl-panel title="Applications" [count]="list.length" data-testid="export-apps">
            <div class="fl-table-wrap">
              <table flTable>
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col">How it comes back</th>
                    <th scope="col" class="is-num">Variables</th>
                    <th scope="col" class="is-num">Secrets to set again</th>
                  </tr>
                </thead>
                <tbody>
                  @for (e of list; track e.id) {
                    <tr>
                      <td>{{ e.name }}</td>
                      <td class="whitespace-normal">{{ howBack(e.origin) }}</td>
                      <td class="is-num">{{ e.variables.length }}</td>
                      <td class="is-num">{{ e.secrets.length }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </fl-panel>

          @for (e of list; track e.id) {
            <app-db-logical-backup [appId]="e.id" [title]="e.name + ' · data'" />
          }

          <fl-alert tone="info" title="Your applications keep running here">
            An export copies; it changes nothing in your space. Secret values are not exported: set
            them again where you deploy.
            <a class="fl-link" [href]="installUrl" target="_blank" rel="noopener">Install Flui</a>
          </fl-alert>
        }
      } @else if (failed()) {
        <fl-empty-state title="Your applications could not be read" body="Try again in a moment." />
      } @else {
        <fl-loading-state />
      }
    </div>
  `,
})
export class GuestExportComponent {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).apiBaseUrl}/api/v1`;
  protected readonly installUrl = INSTALL_FLUI_URL;
  protected readonly howBack = howBack;
  protected readonly crumbs = [{ label: 'Your space', link: '/space' }, { label: 'Export' }];
  protected readonly entries = signal<ExportEntry[] | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    this.http
      .get<GuestSpace | null>(`${this.base}/sandbox/space`)
      .pipe(
        switchMap((space) => {
          const apps = space?.applications ?? [];
          if (apps.length === 0) return of([] as ExportEntry[]);
          return forkJoin(
            apps.map((a) =>
              forkJoin({
                app: this.http.get<ExportedApp>(
                  `${this.base}/applications/${encodeURIComponent(a.id)}`,
                ),
                vars: this.http
                  .get<ExportedVariables>(
                    `${this.base}/variables/applications/${encodeURIComponent(a.id)}`,
                  )
                  .pipe(catchError(() => of(null))),
              }).pipe(map(({ app, vars }) => exportEntry({ ...app, name: a.name }, vars))),
            ),
          );
        }),
        catchError(() => {
          this.failed.set(true);
          return of(null);
        }),
      )
      .subscribe((list) => {
        if (list) this.entries.set(list);
      });
  }

  protected download(): void {
    const list = this.entries();
    if (!list?.length) return;
    const at = new Date();
    const blob = new Blob([exportNotes(list, at)], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `flui-export-${at.toISOString().slice(0, 10)}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
