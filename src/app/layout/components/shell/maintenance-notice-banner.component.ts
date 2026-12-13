import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap, timer } from 'rxjs';
import {
  MaintenanceNotice,
  MaintenanceNoticeService,
} from '../../../features/service/maintenance-notice.service';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';

const POLL_MS = 5 * 60_000;

@Component({
  selector: 'app-maintenance-notice-banner',
  imports: [FlButton, FlStatus],
  template: `
    @for (notice of notices(); track notice.clusterId) {
      <div
        role="status"
        class="border-b border-fl-border bg-fl-surface px-4 py-1.5 text-fl-body-sm"
        data-testid="maintenance-notice"
      >
        <div class="fl-row">
          <fl-status
            [tone]="notice.state === 'open' ? 'warning' : 'neutral'"
            [label]="notice.state === 'open' ? 'Maintenance under way' : 'Maintenance'"
          />
          <span class="text-fl-ink-secondary">{{ sentence(notice) }}</span>
          <button
            flButton="ghost"
            size="sm"
            type="button"
            [attr.aria-expanded]="open() === notice.clusterId"
            (click)="toggle(notice.clusterId)"
          >
            {{ open() === notice.clusterId ? 'Hide' : 'Details' }}
          </button>
        </div>
        @if (open() === notice.clusterId) {
          <ul class="mt-1 list-disc pl-6 text-fl-caption text-fl-ink-muted">
            @for (line of notice.planned; track line) {
              <li>{{ line }}</li>
            }
            @if (notice.apps.length) {
              <li>Your applications there: {{ names(notice) }}.</li>
            }
          </ul>
        }
      </div>
    }
  `,
})
export class MaintenanceNoticeBannerComponent {
  private readonly service = inject(MaintenanceNoticeService);
  protected readonly open = signal<string | null>(null);
  protected readonly notices = toSignal(
    timer(0, POLL_MS).pipe(switchMap(() => this.service.list().pipe(catchError(() => of([]))))),
    { initialValue: [] as MaintenanceNotice[] },
  );

  protected toggle(clusterId: string): void {
    this.open.update((current) => (current === clusterId ? null : clusterId));
  }

  protected sentence(notice: MaintenanceNotice): string {
    const end = clock(notice.closesAt);
    if (notice.state === 'open') return `Until ${end}: ${notice.effect}.`;
    return `${dayOf(notice.opensAt)} ${clock(notice.opensAt)}–${end}: ${notice.effect}.`;
  }

  protected names(notice: MaintenanceNotice): string {
    return notice.apps.map((app) => app.name).join(', ');
  }
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function dayOf(iso: string): string {
  const at = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (at.toDateString() === today.toDateString()) return 'Today';
  if (at.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
  return at.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
