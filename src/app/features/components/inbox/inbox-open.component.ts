import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { InboxService } from '../../../core/api/api/inbox.service';
import { InboxStore } from '../../../core/services/inbox.store';
import { FlButton } from '../../../ui/primitives/button';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';

/** Where a notification leads: what it was about, asked to Flui now. */
@Component({
  selector: 'app-inbox-open',
  imports: [RouterLink, FlButton, FlEmptyState, FlErrorState, FlLoadingState],
  template: `
    <div class="fl-page">
      @switch (state()) {
        @case ('gone') {
          <fl-empty-state title="Nothing here any more" data-testid="gone">
            <a flButton="primary" routerLink="/inbox" [replaceUrl]="true">Open the Inbox</a>
          </fl-empty-state>
        }
        @case ('unread') {
          <fl-error-state title="Flui did not answer" (retry)="open()" />
        }
        @default {
          <fl-loading-state [rows]="3" />
        }
      }
    </div>
  `,
})
export class InboxOpenComponent {
  private readonly api = inject(InboxService);
  private readonly inbox = inject(InboxStore);
  private readonly router = inject(Router);
  private id = '';
  protected readonly state = signal<'asking' | 'gone' | 'unread'>('asking');

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.id = params.get('id') ?? '';
        void this.open();
      });
  }

  protected async open(): Promise<void> {
    const id = this.id;
    this.state.set('asking');
    try {
      const item = await firstValueFrom(this.api.inboxControllerOne(id));
      if (id !== this.id) return;
      void this.inbox.markRead([id]);
      await this.router.navigateByUrl(item.link || '/inbox', { replaceUrl: true });
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      this.state.set(status === 404 || status === 400 ? 'gone' : 'unread');
    }
  }
}
