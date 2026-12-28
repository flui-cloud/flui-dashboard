import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideBell, lucideCheck } from '@ng-icons/lucide';
import { AppNotification, NotificationService } from '../../../core/services/notification.service';
import { InboxStore } from '../../../core/services/inbox.store';
import { InboxItemComponent } from '../../../features/components/inbox/inbox-item.component';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { NotificationItemComponent } from './notification-item.component';

const SHOWN = 10;

@Component({
  selector: 'app-notification-panel',
  imports: [
    RouterLink,
    FlEmptyState,
    FlButton,
    FlIcon,
    InboxItemComponent,
    NotificationItemComponent,
  ],
  providers: [provideIcons({ lucideBell, lucideCheck })],
  host: { '(document:click)': 'onDocumentClick()', '(document:keydown.escape)': 'onEscape()' },
  template: `
    <div class="relative">
      <button
        #trigger
        type="button"
        class="fl-topbar__icon"
        [attr.aria-label]="triggerLabel()"
        [attr.aria-expanded]="isOpen()"
        (click)="togglePanel($event)"
      >
        <fl-icon name="lucideBell" />
        @if (unread() > 0) {
          <span class="fl-topbar__dot"></span>
        }
      </button>

      @if (isOpen()) {
        <div
          class="fl-popover max-sm:fixed max-sm:inset-x-3 max-sm:top-14 max-sm:w-auto"
          role="dialog"
          aria-label="Notifications"
          (click)="$event.stopPropagation()"
        >
          <div class="fl-popover__header">
            <span class="fl-popover__title">Notifications</span>
            @if (unread() > 0) {
              <button flButton="ghost" size="sm" type="button" (click)="markAllRead()">
                <fl-icon name="lucideCheck" />
                Mark all read
              </button>
            }
          </div>

          <div class="fl-popover__body">
            @if (inbox.stale() && inbox.readAt()) {
              <p class="m-0 px-4 py-2 text-fl-caption text-fl-ink-secondary" role="status">
                Flui cannot be reached. This may be out of date.
              </p>
            }
            @for (item of news(); track item.id) {
              <app-inbox-item [item]="item" [compact]="true" (opened)="isOpen.set(false)" />
            }
            @for (notif of notifService.notifications(); track notif.id) {
              <app-notification-item
                [notification]="notif"
                [expanded]="expandedId() === notif.id"
                (clicked)="onItemClicked(notif)"
                (deleted)="notifService.remove(notif.id)"
                (expandToggled)="toggleExpanded(notif.id)"
                (linkClicked)="onLinkClicked(notif)"
                (actionTriggered)="onActionTriggered(notif)"
              />
            }
            @if (news().length === 0 && notifService.notifications().length === 0) {
              <fl-empty-state
                icon="lucideBell"
                title="Nothing new"
                body="What happens to your apps appears here."
                [compact]="true"
              />
            }
          </div>

          @if (inbox.available()) {
            <div class="fl-popover__footer">
              <a class="fl-link" routerLink="/inbox" (click)="isOpen.set(false)">Open Inbox</a>
              @if (inbox.waiting(); as waiting) {
                ·
                <a class="fl-link" routerLink="/inbox/waiting" (click)="isOpen.set(false)"
                  >{{ waiting }} waiting for you</a
                >
              }
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class NotificationPanelComponent {
  protected notifService = inject(NotificationService);
  protected readonly inbox = inject(InboxStore);
  private readonly router = inject(Router);

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  protected isOpen = signal(false);
  protected expandedId = signal<string | null>(null);

  protected readonly news = computed(() => this.inbox.latest().slice(0, SHOWN));
  protected readonly unread = computed(() => this.inbox.unread() + this.notifService.unreadCount());

  protected readonly triggerLabel = computed(() => {
    const count = this.unread();
    return count > 0 ? `Notifications, ${count} unread` : 'Notifications';
  });

  protected markAllRead(): void {
    void this.inbox.markRead();
    this.notifService.markAllRead();
  }

  onDocumentClick(): void {
    if (this.isOpen()) {
      this.isOpen.set(false);
    }
  }

  onEscape(): void {
    if (!this.isOpen()) return;
    this.isOpen.set(false);
    this.trigger().nativeElement.focus();
  }

  togglePanel(event: Event): void {
    event.stopPropagation();
    this.isOpen.update((v) => !v);
  }

  onItemClicked(notif: AppNotification): void {
    this.notifService.markRead(notif.id);
    this.expandedId.update((current) => (current === notif.id ? null : notif.id));
  }

  toggleExpanded(id: string): void {
    this.expandedId.update((current) => (current === id ? null : id));
  }

  onLinkClicked(notif: AppNotification): void {
    if (notif.link) {
      this.notifService.markRead(notif.id);
      this.router.navigateByUrl(notif.link.route);
      this.isOpen.set(false);
    }
  }

  onActionTriggered(notif: AppNotification): void {
    if (notif.action) {
      this.notifService.markRead(notif.id);
      this.notifService.triggerAction(notif.action.key);
      this.isOpen.set(false);
    }
  }
}
