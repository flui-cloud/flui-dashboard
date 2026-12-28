import { Component, computed, inject, output } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { InstancePageStore } from '../data/instance-page.store';
import { isPreparing, moment, stateView } from '../data/instance-view';
import { needsDataRole } from '../data/real-data';
import { CopyProgress } from './copy-progress';
import { InstanceDataChoices } from './instance-data-choices';
import { InstanceLastBackup } from './instance-last-backup';
import { InstanceDialogs } from './instance-dialogs';
import { WaitingBackups } from './waiting-backups';

/** How far an instance is, why it stopped and what can be done about it. */
@Component({
  selector: 'app-instance-state',
  imports: [
    CopyProgress,
    InstanceDataChoices,
    FlAlert,
    FlButton,
    FlPanel,
    FlStatus,
    InstanceLastBackup,
    WaitingBackups,
  ],
  template: `
    @let instance = store.instance()!;
    @if (preparing()) {
      <app-copy-progress
        [title]="title()"
        [progress]="instance.attempt?.progress ?? 0"
        [waitingFor]="instance.attempt?.waitingFor ?? []"
        [trouble]="instance.attempt?.trouble ?? null"
        [note]="
          instance.waitingForRoom
            ? 'There is no room for it yet. It starts by itself once a server has room.'
            : null
        "
      />
    }
    @if (instance.lastBackup) {
      <app-instance-last-backup />
    }
    @if (instance.state === 'asleep') {
      @if (instance.lastError) {
        <fl-alert tone="warning" title="It is still asleep" data-testid="instance-not-woken">
          {{ instance.lastError }}
        </fl-alert>
      }
      <fl-alert [title]="sleeps()" data-testid="instance-asleep">
        {{
          instance.asleep?.stopped === false
            ? 'Its applications are stopping.'
            : 'Nothing of it runs.'
        }}
        Its data is kept.
        @if (instance.addresses?.length) {
          Visiting one of its addresses wakes it up.
        }
        @if (store.mayWake()) {
          <button
            alertActions
            flButton
            size="sm"
            type="button"
            [disabled]="store.working()"
            (click)="store.wake()"
            data-testid="wake-instance"
          >
            Wake up
          </button>
        }
      </fl-alert>
    }
    @if (instance.state === 'failed') {
      <fl-alert tone="error" title="It could not be prepared" data-testid="instance-failed">
        {{ reason() }}
        @if (store.emptied() && store.takesRealData() && !store.mayCopyData()) {
          <span class="mt-1 block" data-testid="copy-needs-role">{{ needsRole }}</span>
        }
        @if (store.mayRetry() && !store.emptied()) {
          <app-waiting-backups doing="Trying again" [backups]="instance.newBackups" />
        }
        @if (store.mayRetry() && !store.emptied()) {
          <button
            alertActions
            flButton
            size="sm"
            type="button"
            [disabled]="store.working()"
            (click)="store.retry(false)"
          >
            Try again
          </button>
        }
        @if (store.emptied() && store.mayTakeRealData()) {
          <button
            alertActions
            flButton
            size="sm"
            type="button"
            [disabled]="store.working()"
            (click)="dialogs.realData(store)"
            data-testid="copy-data-again"
          >
            Copy the data again
          </button>
        }
        @if (store.emptied() && store.mayRenewData()) {
          <button
            alertActions
            flButton
            size="sm"
            type="button"
            [disabled]="store.working()"
            (click)="store.recreateData()"
            data-testid="empty-instead"
          >
            Start with empty data
          </button>
        }
      </fl-alert>
    }
    @if (instance.state === 'needs_check') {
      <fl-alert tone="warning" title="Its data needs a check" data-testid="instance-needs-check">
        {{ reason() || 'A release may have left its data half changed.' }}
      </fl-alert>
      @if (store.mayRetry()) {
        <app-instance-data-choices />
      }
    }
    @if (instance.state === 'removal_blocked' && !instance.lastBackup) {
      <fl-alert
        tone="error"
        title="Something of it could not be removed"
        data-testid="instance-blocked"
      >
        {{ reason() || 'What is left is listed below.' }}
        @if (store.mayRemove()) {
          <button alertActions flButton size="sm" type="button" (click)="again.emit()">
            Try the removal again
          </button>
        }
        @if (store.mayAbandon()) {
          <button
            alertActions
            flButton="ghost"
            size="sm"
            type="button"
            [disabled]="store.working()"
            (click)="store.abandon()"
          >
            Stop waiting
          </button>
        }
      </fl-alert>
    }
    @if (instance.state === 'abandoned') {
      <fl-alert title="Its removal was given up">
        What is listed below still uses the cluster until somebody removes it.
      </fl-alert>
    }
    @if (instance.remains.length) {
      <fl-panel title="Still there" [count]="instance.remains.length" [flush]="true">
        <ul class="divide-y divide-fl-border-subtle text-fl-body">
          @for (left of instance.remains; track left.kind + left.name) {
            <li class="flex flex-col gap-1 px-4 py-2.5" data-testid="instance-remain">
              <span class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span class="min-w-0 break-all">
                  <span class="text-fl-ink-muted">{{ left.kind }}</span>
                  <span class="ml-2 font-medium">{{ left.name }}</span>
                  @if (left.where) {
                    <span class="ml-2 text-fl-ink-muted">{{ left.where }}</span>
                  }
                </span>
                @if (left.leftToYou) {
                  <fl-status tone="warning" label="Left to you" />
                }
              </span>
              @if (left.reason) {
                <span class="text-fl-body-sm">{{ left.reason }}</span>
              }
            </li>
          }
        </ul>
      </fl-panel>
    }
  `,
  host: { class: 'fl-stack empty:hidden' },
})
export class InstanceState {
  protected readonly store = inject(InstancePageStore);
  protected readonly dialogs = inject(InstanceDialogs);
  readonly again = output<void>();
  protected readonly needsRole = needsDataRole('Copying its data again');
  protected readonly preparing = computed(() => isPreparing(this.store.instance()!.state));
  /** One that wakes up was prepared long ago: it only starts again. */
  protected readonly title = computed(() => stateView(this.store.instance()!).label);
  protected readonly sleeps = computed(() => {
    const { asleep } = this.store.instance()!;
    if (!asleep) return 'Asleep';
    const why = asleep.by === 'idle' ? ', as nobody was visiting it' : '';
    return `Asleep since ${moment(asleep.since)}${why}`;
  });
  protected readonly reason = computed(() => {
    const { lastError, attempt } = this.store.instance()!;
    return lastError ?? attempt?.error ?? '';
  });
}
