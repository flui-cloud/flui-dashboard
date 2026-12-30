import { Component, computed, inject, input, output } from '@angular/core';
import { formatDate as formatDateIn } from '@angular/common';
import { provideIcons } from '@ng-icons/core';
import {
  lucideRocket,
  lucideRotateCcw,
  lucideArrowUpDown,
  lucideCpu,
  lucideRefreshCw,
  lucidePlay,
  lucideSquare,
  lucideSettings,
  lucideGitCommit,
  lucideWand,
  lucideWrench,
} from '@ng-icons/lucide';
import { AppAuditEventSummaryDto } from '../../../core/api/model/appAuditEventSummaryDto';
import { PromotedFromDto } from '../../../core/api/model/promotedFromDto';
import { AppRevisionsService, AuditEventType } from '../../service/app-revisions.service';
import { shortCommit, shortImageId } from '../../model/image-ref';
import { ApplicationService } from '../../service/application.service';
import { PermissionService } from '../../../core/services/permission.service';
import { accessOf } from '../../model/app-access';
import { promotable } from './app-promotion';
import { appEventText } from './app-recap-view';
import { formatRelativeDate } from './builds/build-format.utils';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlActionsMenu, MenuAction } from '../../../ui/overlays/actions-menu';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlStatus } from '../../../ui/primitives/status';
import { FlTag } from '../../../ui/primitives/tag';

const ROLLBACK: MenuAction = {
  id: 'rollback',
  label: 'Roll back to this revision…',
  danger: true,
};
const PROMOTE: MenuAction = { id: 'promote', label: 'Promote to another application…' };

@Component({
  selector: 'app-activity-feed',
  standalone: true,
  imports: [
    FlPanel,
    FlTable,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlActionsMenu,
    FlButton,
    FlIcon,
    FlStatus,
    FlTag,
  ],
  providers: [
    provideIcons({
      lucideRocket,
      lucideRotateCcw,
      lucideArrowUpDown,
      lucideCpu,
      lucideRefreshCw,
      lucidePlay,
      lucideSquare,
      lucideSettings,
      lucideGitCommit,
      lucideWand,
      lucideWrench,
    }),
  ],
  template: `
    <fl-panel title="Revision history" [count]="service.eventsTotal()" [flush]="true">
      <div panelToolbar class="fl-toolbar" role="toolbar" aria-label="Filters">
        <div class="fl-toolbar__group max-w-full overflow-x-auto">
          <div class="fl-segmented shrink-0" role="group" aria-label="Event type">
            @for (filter of filters; track filter.label) {
              <button
                type="button"
                [attr.aria-pressed]="activeFilter() === filter.value"
                (click)="filterChange.emit(filter.value)"
              >
                {{ filter.label }}
              </button>
            }
          </div>
        </div>
      </div>

      @if (service.eventsLoading()) {
        <fl-loading-state [rows]="4" />
      } @else if (service.eventsError()) {
        <fl-error-state
          title="Could not load revisions"
          [reason]="service.eventsError()"
          (retry)="filterChange.emit(activeFilter())"
        />
      } @else if (service.events().length === 0) {
        <fl-empty-state title="No activity yet" />
      } @else {
        <div class="fl-table-wrap relative">
          <table flTable density="dense">
            <thead>
              <tr>
                <th scope="col">Revision</th>
                <th scope="col">Change</th>
                <th scope="col">Status</th>
                <th scope="col">By</th>
                <th scope="col" class="is-num">When</th>
                <th scope="col" class="is-fit"><span class="fl-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (event of service.events(); track event.id) {
                <tr>
                  <td>
                    @if (event.revisionNumber) {
                      <span class="fl-mono">#{{ event.revisionNumber }}</span>
                    } @else {
                      <span class="fl-muted">—</span>
                    }
                  </td>
                  <td class="is-wrap">
                    <div class="flex min-w-0 flex-wrap items-center gap-2">
                      <span class="flex min-w-0 items-center gap-2">
                        <fl-icon
                          class="shrink-0 text-fl-ink-muted"
                          [name]="isAutoFix(event) ? 'lucideWand' : getEventIcon(event.eventType)"
                          [size]="14"
                        />
                        <span class="min-w-0 break-words">{{ formatChangeMetadata(event) }}</span>
                      </span>
                      @if (isAutoFix(event)) {
                        <fl-tag>Automatic remediation</fl-tag>
                      }
                    </div>
                    @if (promotedFrom(event); as said) {
                      <span
                        class="block text-fl-caption text-fl-ink-muted"
                        data-testid="promoted-from"
                        >{{ said }}</span
                      >
                    }
                    @if (artifactsOf(event); as said) {
                      <span
                        class="block text-fl-caption text-fl-ink-muted"
                        [title]="event.imageDigest ?? ''"
                        data-testid="event-artifacts"
                        >{{ said }}</span
                      >
                    }
                  </td>
                  <td>
                    @if (isCurrentRevision(event)) {
                      <fl-status tone="success" label="Running" />
                    } @else {
                      <span class="fl-muted">—</span>
                    }
                  </td>
                  <td>{{ formatActor(event.actor) }}</td>
                  <td class="is-num" [title]="formatDate(event.createdAt)">
                    {{ relativeDate(event.createdAt) }}
                  </td>
                  <td class="is-fit">
                    @if (actionsOf(event); as actions) {
                      <fl-actions-menu
                        [compact]="true"
                        [label]="'Actions for revision ' + event.revisionNumber"
                        [items]="actions"
                        (action)="act($event, event)"
                      />
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (service.eventsTotal() > service.events().length) {
          <div class="flex justify-center border-t border-fl-border-subtle p-3">
            <button flButton size="sm" type="button" (click)="loadMore.emit()">
              Load more ({{ service.eventsTotal() - service.events().length }} remaining)
            </button>
          </div>
        }
      }
    </fl-panel>
  `,
})
export class AppActivityFeedComponent {
  service = inject(AppRevisionsService);
  private readonly appService = inject(ApplicationService);
  private readonly permissions = inject(PermissionService);

  readonly activeFilter = input<AuditEventType>();
  readonly filterChange = output<AuditEventType | undefined>();
  readonly loadMore = output<void>();
  readonly rollback = output<AppAuditEventSummaryDto>();
  readonly promote = output<AppAuditEventSummaryDto>();

  filters: { label: string; value: AuditEventType | undefined }[] = [
    { label: 'All', value: undefined },
    { label: 'Deploy', value: 'deploy' },
    { label: 'Scale', value: 'scale' },
    { label: 'Restart', value: 'restart' },
    { label: 'Stop and start', value: 'stop' },
    { label: 'Resources', value: 'resource_update' },
  ];

  isCurrentRevision(event: AppAuditEventSummaryDto): boolean {
    const app = this.appService.selectedApplication();
    return !!app && !!(app as any).currentRevisionId && (app as any).currentRevisionId === event.id;
  }

  private readonly mayRelease = computed(
    () =>
      this.permissions.can('app:deploy') &&
      accessOf(this.appService.selectedApplication())?.readOnly !== true,
  );

  canRollback(event: AppAuditEventSummaryDto): boolean {
    return (
      this.mayRelease() &&
      (event.eventType === 'deploy' || event.eventType === 'rollback') &&
      !this.isCurrentRevision(event) &&
      event.revisionNumber != null
    );
  }

  canPromote(event: AppAuditEventSummaryDto): boolean {
    return (
      this.mayRelease() &&
      (event.eventType === 'deploy' || event.eventType === 'rollback') &&
      event.revisionNumber != null &&
      promotable(this.appService.selectedApplication())
    );
  }

  protected actionsOf(event: AppAuditEventSummaryDto): readonly MenuAction[] | null {
    const actions = [
      ...(this.canPromote(event) ? [PROMOTE] : []),
      ...(this.canRollback(event) ? [{ ...ROLLBACK, disabled: this.service.rollingBack() }] : []),
    ];
    return actions.length ? actions : null;
  }

  protected act(action: string, event: AppAuditEventSummaryDto): void {
    if (action === 'promote') this.promote.emit(event);
    else this.rollback.emit(event);
  }

  isAutoFix(event: AppAuditEventSummaryDto): boolean {
    const meta = event.changeMetadata as { autoFix?: boolean } | null | undefined;
    if (meta?.autoFix) return true;
    return event.actor?.type === 'system' && event.actor?.id === 'actuator';
  }

  getEventIcon(type: string): string {
    const icons: Record<string, string> = {
      deploy: 'lucideRocket',
      rollback: 'lucideRotateCcw',
      scale: 'lucideArrowUpDown',
      resource_update: 'lucideCpu',
      restart: 'lucideRefreshCw',
      start: 'lucidePlay',
      stop: 'lucideSquare',
      config_update: 'lucideSettings',
      created: 'lucideGitCommit',
      reconciled: 'lucideRefreshCw',
      maintenance: 'lucideWrench',
    };
    return icons[type] ?? 'lucideGitCommit';
  }

  formatActor(actor?: { type: string; name?: string | null }): string {
    return actor?.name ?? actor?.type ?? 'system';
  }

  formatDate(iso: string): string {
    return formatDateIn(iso, 'd MMM y, HH:mm', 'en-US');
  }

  relativeDate(iso: string): string {
    return formatRelativeDate(iso);
  }

  /** An API from before digests leaves the field out: nothing is said then, not that it is unknown. */
  protected artifactsOf({ commitSha, imageDigest }: AppAuditEventSummaryDto): string {
    const parts = [
      commitSha ? `Commit ${shortCommit(commitSha)}` : '',
      imageDigest ? `image ${shortImageId(imageDigest)}` : '',
    ].filter(Boolean);
    const said = parts.join(' · ');
    return said.charAt(0).toUpperCase() + said.slice(1);
  }

  /** The name is only there for whoever may see that application, and while it exists. */
  protected promotedFrom({ changeMetadata }: AppAuditEventSummaryDto): string {
    const from = (changeMetadata as { promotedFrom?: PromotedFromDto } | null)?.promotedFrom;
    if (!from) return '';
    if (from.temporaryInstance) {
      return `Tried in the temporary instance ${from.temporaryInstance}, revision #${from.revisionNumber} there`;
    }
    const name = this.appService.applications().find((a) => a.id === from.applicationId)?.name;
    return `Promoted from ${name ?? 'another application'}, revision #${from.revisionNumber}`;
  }

  formatChangeMetadata(event: AppAuditEventSummaryDto): string {
    return appEventText(event);
  }
}
