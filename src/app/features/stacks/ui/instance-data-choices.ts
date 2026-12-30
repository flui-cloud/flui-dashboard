import { Component, computed, inject, linkedSignal } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { backTo, backToMeans, keepsNothing } from '../data/instance-data-view';
import { InstancePageStore } from '../data/instance-page.store';
import { InstancePullRequest } from '../data/instance-pull-request.store';
import { RUN_LAST_COMMIT, shortCommit } from '../data/previews-view';
import { needsDataRole } from '../data/real-data';
import { DataChecked } from './data-checked';
import { InstanceDialogs } from './instance-dialogs';
import { Said } from './said';
import { WaitingBackups } from './waiting-backups';

/** The ways out for an instance whose data may be half changed, next to each other. */
@Component({
  selector: 'app-instance-data-choices',
  imports: [DataChecked, FlAlert, FlButton, FlPanel, FlStatus, Said, WaitingBackups, FlDetails],
  template: `
    <fl-panel title="What to do with its data" [flush]="true">
      <ul class="divide-y divide-fl-border-subtle text-fl-body">
        <li
          class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3"
          data-testid="data-keep"
        >
          <span class="flex min-w-0 flex-1 basis-72 flex-col gap-0.5">
            <span class="font-medium">Keep it as it is</span>
            @if (!again.building()) {
              <span class="text-fl-body-sm text-fl-ink-muted"
                >Look at it first.
                @if (again.leads()) {
                  The last commit of its pull request then runs on it.
                }
                <app-waiting-backups doing="Going on" [backups]="store.instance()?.newBackups" />
              </span>
            }
            @if (commit(); as last) {
              <span class="text-fl-body-sm" data-testid="last-commit">
                <fl-status [tone]="last.tone" [label]="last.label" />
                @if (last.note) {
                  <fl-details label="Why" [about]="last.label" class="whitespace-pre-line">{{
                    last.note
                  }}</fl-details>
                }
              </span>
            }
          </span>
          @if (again.building()) {
            <fl-status tone="success" label="Chosen" data-testid="data-chosen" />
          } @else {
            <app-data-checked
              [working]="store.working() || again.looking() || (again.leads() && again.masked())"
              [action]="again.leads() ? runLastCommit : 'Try again'"
              [(checked)]="checked"
              (go)="goOn()"
            />
          }
          @if (again.leads() && again.masked()) {
            <span class="basis-full text-fl-body-sm" data-testid="masked-commit"
              >Names are hidden. Turn mask mode off to run it.</span
            >
          }
          @if (store.newerCommit(); as why) {
            <fl-alert
              class="basis-full"
              tone="warning"
              title="A newer commit waits"
              data-testid="newer-commit"
            >
              <app-said [text]="why" />
            </fl-alert>
          }
        </li>
        @if (restores(); as text) {
          <li
            class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3"
            data-testid="data-restore"
          >
            <span class="flex min-w-0 flex-1 basis-72 flex-col gap-0.5">
              <span class="font-medium">Restore saved data</span>
              <span class="text-fl-body-sm text-fl-ink-muted">{{ text }}</span>
              <fl-details about="on restoring saved data" [items]="restoring()" />
              @if (!store.mayRestore()) {
                <span class="text-fl-body-sm" data-testid="restore-needs-role">{{
                  needsRole('Restoring data of the original')
                }}</span>
              }
            </span>
            <button
              flButton
              size="sm"
              type="button"
              [disabled]="store.working() || !store.mayRestore()"
              (click)="store.restoreData()"
            >
              Restore
            </button>
          </li>
        }
        <li
          class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3"
          data-testid="data-empty"
        >
          <span class="flex min-w-0 flex-1 basis-72 flex-col gap-0.5">
            <span class="font-medium">Start again with empty data</span>
            <span class="text-fl-body-sm text-fl-ink-muted">{{ empties }}</span>
          </span>
          <button
            flButton
            size="sm"
            type="button"
            [disabled]="store.working()"
            (click)="store.recreateData()"
          >
            Start again
          </button>
        </li>
        @if (store.takesRealData()) {
          <li
            class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3"
            data-testid="data-real"
          >
            <span class="flex min-w-0 flex-1 basis-72 flex-col gap-0.5">
              <span class="font-medium">Replace it with that of the original</span>
              <span class="text-fl-body-sm text-fl-ink-muted">{{ empties }}</span>
              @if (!store.mayCopyData()) {
                <span class="text-fl-body-sm" data-testid="copy-needs-role">{{
                  needsRole('Copying it')
                }}</span>
              }
            </span>
            <button
              flButton
              size="sm"
              type="button"
              [disabled]="store.working() || !store.mayCopyData()"
              (click)="dialogs.realData(store)"
            >
              Replace…
            </button>
          </li>
        }
      </ul>
    </fl-panel>
  `,
  host: { class: 'block' },
})
export class InstanceDataChoices {
  protected readonly store = inject(InstancePageStore);
  protected readonly dialogs = inject(InstanceDialogs);
  protected readonly again = inject(InstancePullRequest);
  protected readonly runLastCommit = RUN_LAST_COMMIT;
  /** Said again for every stop: it is about the data as it is then. */
  protected readonly checked = linkedSignal({
    source: this.store.stage,
    computation: () => false,
  });
  /** What keeps the last commit from this data. While it is built, the notice above says so. */
  protected readonly commit = computed(() => {
    const now = this.again.now();
    if (!now || !this.again.leads()) return null;
    const name = `Commit ${shortCommit(now.commit)}`;
    if (now.state === 'waiting') {
      return { tone: 'warning' as const, label: `${name} waits`, note: now.note };
    }
    return now.state === 'stopped'
      ? { tone: 'error' as const, label: `${name} stopped`, note: now.note }
      : null;
  });
  protected readonly restores = computed(() => {
    const data = this.store.instance()?.data;
    return data && this.store.savedAt() ? backTo(data) : null;
  });
  protected readonly restoring = computed(() => {
    const data = this.store.instance()?.data;
    return data ? backToMeans(data) : [];
  });
  protected readonly needsRole = needsDataRole;
  protected readonly empties = keepsNothing;

  protected async goOn(): Promise<void> {
    if (!this.again.leads()) return this.store.retry(true);
    if (await this.again.runLastCommit()) this.checked.set(false);
  }
}
