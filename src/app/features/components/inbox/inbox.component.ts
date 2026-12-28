import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { InboxStore, InboxView } from '../../../core/services/inbox.store';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTabs } from '../../../ui/patterns/tabs';
import { FlButton } from '../../../ui/primitives/button';
import { InboxItemComponent } from './inbox-item.component';

const EMPTY: Record<InboxView, { title: string; body: string }> = {
  inbox: {
    title: 'Nothing new',
    body: 'Requests of your agents, how operations ended and problems with your apps appear here, on every device.',
  },
  waiting: { title: 'Nothing waits for you', body: 'Requests that need your answer appear here.' },
  archived: { title: 'Nothing archived', body: 'What you put away stays here for 90 days.' },
};

@Component({
  selector: 'app-inbox',
  imports: [
    DatePipe,
    FlAlert,
    FlPageHeader,
    FlPanel,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlTabs,
    FlButton,
    InboxItemComponent,
  ],
  template: `
    <div class="fl-page">
      <fl-page-header title="Inbox">
        @if (inbox.unread() > 0) {
          <button
            headerActions
            flButton
            size="sm"
            type="button"
            (click)="inbox.markRead()"
            data-testid="read-all"
          >
            Mark all as read
          </button>
        }
        <fl-tabs [tabs]="tabs()" label="Inbox views" />
      </fl-page-header>

      @if (inbox.problem(); as problem) {
        <fl-alert tone="error" title="That did not work" data-testid="inbox-problem">{{
          problem
        }}</fl-alert>
      }
      @if (inbox.stale() && inbox.readAt(); as at) {
        <fl-alert tone="warning" title="This may be out of date" data-testid="inbox-stale">
          Flui cannot be reached. Last updated at {{ inbox.readAt() | date: 'HH:mm' }}.
          <button alertActions flButton size="sm" type="button" (click)="inbox.load()">
            Try again
          </button>
        </fl-alert>
      }

      <fl-panel [title]="title()" [flush]="inbox.items().length > 0">
        @if (!inbox.available()) {
          <fl-empty-state
            title="Sign in to have an Inbox"
            body="What happens to your apps is kept here once you have an account."
          />
        } @else if (inbox.items().length > 0) {
          <ul class="m-0 list-none divide-y divide-fl-border-subtle p-0">
            @for (item of inbox.items(); track item.id) {
              <li><app-inbox-item [item]="item" /></li>
            }
          </ul>
        } @else if (inbox.readAt()) {
          <fl-empty-state [title]="empty().title" [body]="empty().body" />
        } @else if (inbox.stale()) {
          <fl-error-state title="Could not load your Inbox" (retry)="inbox.load()" />
        } @else {
          <fl-loading-state [rows]="4" />
        }
      </fl-panel>
    </div>
  `,
})
export class InboxComponent {
  protected readonly inbox = inject(InboxStore);

  protected readonly empty = computed(() => EMPTY[this.inbox.view()]);
  protected readonly title = computed(
    () =>
      ({ inbox: 'Latest first', waiting: 'Waiting for your answer', archived: 'Archived' })[
        this.inbox.view()
      ],
  );
  protected readonly tabs = computed(() => {
    const waiting = this.inbox.waiting();
    return [
      { label: 'All', link: '/inbox', exact: true },
      {
        label: waiting ? `Waiting for you (${waiting})` : 'Waiting for you',
        link: '/inbox/waiting',
      },
      { label: 'Archived', link: '/inbox/archived' },
    ];
  });

  constructor() {
    inject(ActivatedRoute)
      .data.pipe(takeUntilDestroyed())
      .subscribe(({ view }) => this.inbox.show(view as InboxView));
  }
}
