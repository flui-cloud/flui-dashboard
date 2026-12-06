import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { catchError, map, of, switchMap } from 'rxjs';
import { AppConfigService } from '../../../core/services/app-config.service';
import { INSTALL_FLUI_URL } from '../../../core/utils/install-flui';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { DomainRow, GuestEndpoint, domainRows } from './guest-domains';
import { GuestSpace } from './guest-space';

/** The public addresses of a demo guest's applications and their certificates. */
@Component({
  selector: 'app-guest-domains',
  imports: [FlPageHeader, FlPanel, FlTable, FlStatus, FlButton, FlEmptyState, FlLoadingState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fl-page">
      <fl-page-header title="Domains" [breadcrumb]="crumbs">
        <span headerMeta>The public addresses of your applications and their certificates</span>
      </fl-page-header>
      @if (rows(); as list) {
        <fl-panel title="Addresses" [count]="list.length" data-testid="domain-rows">
          @if (list.length === 0) {
            <fl-empty-state
              title="No public address yet"
              body="An application you make public gets an address here, with a certificate of its own."
              [compact]="true"
            />
          } @else {
            <div class="fl-table-wrap">
              <table flTable>
                <thead>
                  <tr>
                    <th scope="col">Address</th>
                    <th scope="col">Application</th>
                    <th scope="col">Certificate</th>
                    <th scope="col">Expires</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of list; track row.id) {
                    <tr>
                      <td>
                        <a
                          class="fl-link fl-mono"
                          [href]="row.url"
                          target="_blank"
                          rel="noopener"
                          >{{ row.address }}</a
                        >
                      </td>
                      <td>{{ row.application }}</td>
                      <td>
                        <fl-status [tone]="row.certificate.tone" [label]="row.certificate.label" />
                        @if (row.note) {
                          <span class="block text-fl-caption text-fl-ink-muted">{{
                            row.note
                          }}</span>
                        }
                      </td>
                      <td>{{ row.expires }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </fl-panel>
        <fl-panel title="A domain of your own">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <p class="m-0 max-w-2xl text-fl-body-sm text-fl-ink-secondary">
              In the trial your applications answer under the demo's own domain. On your own Flui
              you point your domain at it and every application gets a certificate on its own.
            </p>
            <a flButton [href]="installUrl" target="_blank" rel="noopener">Install Flui</a>
          </div>
        </fl-panel>
      } @else if (failed()) {
        <fl-empty-state title="Your addresses could not be read" body="Try again in a moment." />
      } @else {
        <fl-loading-state />
      }
    </div>
  `,
})
export class GuestDomainsComponent {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).apiBaseUrl}/api/v1`;
  protected readonly installUrl = INSTALL_FLUI_URL;
  protected readonly crumbs = [{ label: 'Your space', link: '/space' }, { label: 'Domains' }];
  protected readonly rows = signal<DomainRow[] | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    this.http
      .get<GuestSpace | null>(`${this.base}/sandbox/space`)
      .pipe(
        switchMap((space) =>
          space?.clusterId
            ? this.http
                .get<GuestEndpoint[]>(
                  `${this.base}/clusters/${encodeURIComponent(space.clusterId)}/endpoints`,
                )
                .pipe(map((endpoints) => domainRows(endpoints ?? [], space.applications)))
            : of([] as DomainRow[]),
        ),
        catchError(() => {
          this.failed.set(true);
          return of(null);
        }),
      )
      .subscribe((rows) => {
        if (rows) this.rows.set(rows);
      });
  }
}
