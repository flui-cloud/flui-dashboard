import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FreshnessService } from '../../core/services/freshness.service';
import { NewVersionService } from '../../core/services/new-version.service';
import { PageLoadService } from '../../core/services/page-load.service';
import { PAGE_RELOAD } from '../../core/utils/page-navigator';
import { FlAlert } from '../../ui/patterns/alert';
import { FlButton } from '../../ui/primitives/button';

/** Says when what is on screen may no longer be true, and why a page did not open. */
@Component({
  selector: 'app-network-status-banner',
  imports: [DatePipe, FlAlert, FlButton],
  template: `
    @if (title(); as title) {
      <div [class]="place()" aria-live="polite" data-testid="network-status">
        <fl-alert tone="warning" [title]="title">
          @if (comesBack()) {
            It opens by itself when you are back online.
          } @else if (!load.missing() && since()) {
            What you see is from {{ since() | date: 'HH:mm' }}.
            @if (fresh.offline()) {
              Changes are not sent.
            }
          }
          @if (load.missing() ? !comesBack() : !fresh.offline()) {
            <button alertActions flButton size="sm" type="button" (click)="again()">
              {{ reloads() ? 'Reload' : 'Try again' }}
            </button>
          }
        </fl-alert>
      </div>
    }
  `,
})
export class NetworkStatusBannerComponent {
  protected readonly load = inject(PageLoadService);
  protected readonly fresh = inject(FreshnessService);
  protected readonly version = inject(NewVersionService);
  private readonly reload = inject(PAGE_RELOAD);

  /** Loading the page afresh is what helps, not asking again. */
  protected readonly reloads = computed(
    () =>
      this.version.refused() ||
      (!this.load.missing() && !this.fresh.stale() && (!!this.fresh.old() || this.version.ready())),
  );
  protected readonly comesBack = computed(
    () => this.fresh.offline() && !!this.load.missing()?.blank,
  );
  protected readonly since = computed(() => this.fresh.asOf() ?? this.fresh.old());
  protected readonly title = computed(() => {
    if (this.fresh.offline()) return 'You are offline';
    if (this.version.refused()) return 'Flui was updated. Reload to go on';
    if (this.load.missing()) return 'This page did not open';
    if (this.fresh.stale()) return 'Flui cannot be reached';
    if (this.fresh.old()) return 'This page may be out of date';
    return this.version.ready() ? 'A new version of Flui is ready' : null;
  });
  protected readonly place = computed(
    () =>
      'fl-notice fixed left-1/2 z-50 w-full max-w-sm -translate-x-1/2 px-4 ' +
      (this.load.missing()?.blank ? 'top-1/3' : ''),
  );

  protected again(): void {
    if (this.reloads()) this.reload();
    else if (this.load.missing()) this.load.tryAgain();
    else if (this.fresh.stale()) void this.fresh.tryAgain();
    else this.reload();
  }
}
