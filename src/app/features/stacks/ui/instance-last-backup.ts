import { Component, computed, inject } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { InstancePageStore } from '../data/instance-page.store';
import { InstanceDialogs } from './instance-dialogs';

/** The last backup a removal waits for: how far it is, or what somebody has to choose. */
@Component({
  selector: 'app-instance-last-backup',
  imports: [FlAlert, FlButton, FlPanel, FlStatus],
  template: `
    @let backup = store.instance()!.lastBackup!;
    @switch (backup.state) {
      @case ('waking') {
        <fl-alert title="It wakes up for its last backup" data-testid="last-backup-waking">
          Its end came while it was asleep. It goes away once its databases are backed up.
        </fl-alert>
      }
      @case ('going') {
        <fl-alert title="Its databases are being backed up" data-testid="last-backup-going">
          Everything in it goes once they are stored.
          @if (backup.reason) {
            <span class="mt-1 block">The last try did not work: {{ backup.reason }}</span>
          }
          @if (store.mayAnswerLastBackup()) {
            <button alertActions flButton size="sm" type="button" (click)="without()">
              Remove without a last backup
            </button>
          }
        </fl-alert>
      }
      @default {
        <fl-alert
          tone="warning"
          title="Its last backup could not be made"
          data-testid="last-backup-blocked"
        >
          <span class="font-medium">Nothing was removed.</span> {{ backup.reason }}
          @if (store.mayAnswerLastBackup()) {
            <button
              alertActions
              flButton
              size="sm"
              type="button"
              (click)="dialogs.remove(store, true)"
              data-testid="last-backup-again"
            >
              Try again
            </button>
          }
          @if (store.mayAnswerLastBackup()) {
            <button
              alertActions
              flButton="ghost"
              size="sm"
              type="button"
              (click)="without()"
              data-testid="without-last-backup"
            >
              Remove without a last backup
            </button>
          }
        </fl-alert>
      }
    }
    @if (backup.databases.length) {
      <fl-panel title="Last backup" [flush]="true">
        <ul class="divide-y divide-fl-border-subtle text-fl-body">
          @for (database of backup.databases; track database.name) {
            <li
              class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5"
              data-testid="last-backup-database"
            >
              <span class="min-w-0 break-words">
                <span class="font-medium">{{ database.name }}</span>
                <span class="ml-2 text-fl-ink-muted">in {{ database.destination }}</span>
              </span>
              <fl-status
                [tone]="database.stored ? 'success' : waits() ? 'neutral' : 'progress'"
                [label]="database.stored ? 'Stored' : 'Not stored yet'"
              />
            </li>
          }
        </ul>
      </fl-panel>
    }
  `,
  host: { class: 'fl-stack' },
})
export class InstanceLastBackup {
  protected readonly store = inject(InstancePageStore);
  protected readonly dialogs = inject(InstanceDialogs);
  protected readonly waits = computed(() => this.store.instance()!.lastBackup?.state !== 'going');

  protected without(): void {
    this.dialogs.remove(this.store, false);
  }
}
