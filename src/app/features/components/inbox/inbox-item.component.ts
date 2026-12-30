import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideArchive, lucideArchiveRestore, lucideBell, lucideTrash2 } from '@ng-icons/lucide';
import { InboxItemDto } from '../../../core/api/model/inboxItemDto';
import { NotifyChoicesService } from '../../../core/services/notify-choices.service';
import { InboxStore } from '../../../core/services/inbox.store';
import { FlDetails } from '../../../ui/patterns/details';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlStatus } from '../../../ui/primitives/status';
import { formatTimeSince } from '../../model/dns.models';
import { saidOf, statusOf } from '../../model/inbox.models';
import { requestInView } from '../agents/request-in-view';
import { RequestLines } from '../agents/request-lines';
import { NotifyDialogService } from '../notify/notify-dialog.service';

/** One thing to know or answer. Reading or archiving it never answers it. */
@Component({
  selector: 'app-inbox-item',
  imports: [RouterLink, FlButton, FlDetails, FlIcon, FlStatus, RequestLines],
  providers: [provideIcons({ lucideArchive, lucideArchiveRestore, lucideBell, lucideTrash2 })],
  host: {
    class: 'block px-4 py-3',
    '[class.bg-fl-accent-row]': '!item().read',
    'data-testid': 'inbox-item',
  },
  template: `
    <div class="flex items-center justify-between gap-2">
      <fl-status [tone]="status().tone" [label]="status().label" />
      <div class="flex shrink-0 items-center gap-1">
        <time
          class="fl-num whitespace-nowrap text-fl-caption text-fl-ink-muted"
          [attr.datetime]="item().changedAt"
          >{{ since() }}</time
        >
        @if (choices.available() && (item().applicationId || item().projectId)) {
          <button
            flButton="ghost"
            size="sm"
            [iconOnly]="true"
            type="button"
            aria-label="Notifications like this"
            title="Notifications like this"
            (click)="notify.openFor(item())"
            data-testid="item-notify"
          >
            <fl-icon name="lucideBell" />
          </button>
        }
        @if (item().archived) {
          <button
            flButton="ghost"
            size="sm"
            [iconOnly]="true"
            type="button"
            aria-label="Move back to the Inbox"
            title="Move back to the Inbox"
            (click)="inbox.unarchive([item().id])"
          >
            <fl-icon name="lucideArchiveRestore" />
          </button>
        } @else {
          <button
            flButton="ghost"
            size="sm"
            [iconOnly]="true"
            type="button"
            aria-label="Archive"
            title="Archive"
            (click)="inbox.archive([item().id])"
          >
            <fl-icon name="lucideArchive" />
          </button>
        }
        @if (item().state !== 'waiting' && !compact()) {
          <button
            flButton="ghost"
            size="sm"
            [iconOnly]="true"
            type="button"
            aria-label="Delete"
            title="Delete this notice"
            (click)="inbox.remove(item().id)"
          >
            <fl-icon name="lucideTrash2" />
          </button>
        }
      </div>
    </div>
    <p class="m-0 mt-1 break-words text-fl-body-sm font-medium text-fl-ink">{{ said().what }}</p>
    @if (item().sentence && said().how) {
      <fl-details class="mt-1" label="With what" [about]="'on: ' + said().what">{{
        said().how
      }}</fl-details>
    } @else if ((declared() ?? said()).how; as how) {
      <p class="m-0 mt-1 break-words text-fl-body-sm text-fl-ink">{{ how }}</p>
    }
    @if (declared(); as view) {
      <app-request-lines class="mt-1" [view]="view" />
    }
    @if (item().body) {
      <p class="m-0 mt-1 break-words text-fl-caption text-fl-ink-secondary">{{ item().body }}</p>
    }
    @if (item().link || !item().read) {
      <div class="fl-row mt-2 flex-wrap gap-3">
        @if (item().link; as link) {
          <a
            class="fl-link text-fl-caption"
            [routerLink]="target().path"
            [queryParams]="target().query"
            (click)="open()"
            >{{ item().linkLabel ?? 'Open' }}</a
          >
        }
        @if (!item().read) {
          <button
            type="button"
            class="fl-link text-fl-caption"
            (click)="inbox.markRead([item().id])"
          >
            Mark as read
          </button>
        }
      </div>
    }
  `,
})
export class InboxItemComponent {
  protected readonly inbox = inject(InboxStore);

  protected readonly choices = inject(NotifyChoicesService);
  protected readonly notify = inject(NotifyDialogService);

  readonly item = input.required<InboxItemDto>();
  readonly compact = input(false);
  readonly opened = output<void>();

  protected readonly status = computed(() => statusOf(this.item()));
  protected readonly said = computed(() => saidOf(this.item()));
  protected readonly declared = computed(() => {
    const item = this.item();
    if (item.kind !== 'request' || item.state !== 'waiting') return null;
    return requestInView({ ...item, sentence: item.title });
  });
  protected readonly target = computed(() => {
    const [path, query] = (this.item().link ?? '').split('?');
    return { path, query: Object.fromEntries(new URLSearchParams(query ?? '')) };
  });

  protected since(): string {
    return formatTimeSince(this.item().changedAt);
  }

  protected open(): void {
    void this.inbox.markRead([this.item().id]);
    this.opened.emit();
  }
}
