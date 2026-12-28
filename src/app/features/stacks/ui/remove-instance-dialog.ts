import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { CopiesService } from '../data/copies.service';
import { Problem, copyErrorText, problemOf } from '../data/copy-errors';
import type { InstancePageStore } from '../data/instance-page.store';
import { LastBackupPlanned } from './last-backup-planned';
import { Notes } from './notes';

export interface Removing {
  readonly store: InstancePageStore;
  /** Whether a last backup is what they came for. */
  readonly lastBackup: boolean;
}

@Component({
  selector: 'app-remove-instance-dialog',
  imports: [
    FlAlert,
    FlButton,
    FlDialog,
    FlErrorState,
    FlLoadingState,
    LastBackupPlanned,
    Notes,
    FlDetails,
  ],
  template: `
    <fl-dialog [title]="'Remove ' + instance.name + '?'">
      <p>Everything in it goes. The stack stays as it is.</p>
      @if (preview.error(); as error) {
        <fl-error-state
          title="Could not read what it holds"
          [compact]="true"
          [reason]="wording(error)"
          (retry)="preview.reload()"
        />
      } @else if (!found()) {
        <fl-loading-state [rows]="3" />
      } @else {
        @let what = found()!;
        <dl class="flex flex-col gap-2" data-testid="removal-preview">
          @for (group of groups(); track group.title) {
            <div>
              <dt class="font-medium">{{ group.title }}</dt>
              <dd class="break-words">{{ group.names.join(', ') }}</dd>
            </div>
          }
        </dl>
        @if (!what.volumesKnown) {
          <fl-alert tone="warning" title="Its volumes could not be read: there may be data in it" />
        }
        @if (what.lastBackup; as last) {
          @if (last.possible) {
            <label class="fl-check items-start">
              <input
                type="checkbox"
                [checked]="lastBackup()"
                [disabled]="removing()"
                (change)="lastBackup.set($any($event.target).checked)"
                data-testid="last-backup"
              />
              <span>Back up its databases first</span>
            </label>
            <app-last-backup-planned class="pl-6" [plan]="last" />
            @if (backsUp()) {
              <p class="font-medium" role="status" data-testid="last-backup-loses">
                Only these are kept. All other data is lost.
              </p>
            }
          } @else {
            <p class="font-medium">No last backup can be made</p>
          }
          <fl-details
            [label]="last.possible ? 'How it goes' : 'Why'"
            about="the last backup"
            [items]="last.reason ? [last.reason] : []"
            data-testid="last-backup-reason"
          />
        }
        @if (what.dataWarning && !backsUp()) {
          <fl-alert tone="warning" title="Its data cannot be recovered">
            <fl-details about="on the data that is lost" [items]="[what.dataWarning]" />
          </fl-alert>
        }
        <app-notes label="Read before removing" [notes]="what.notes" />
      }
      @if (problem(); as wrong) {
        <fl-alert tone="error" [title]="wrong.title">{{ wrong.text }}</fl-alert>
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="danger"
          type="button"
          [disabled]="removing() || !found() || preview.isLoading()"
          (click)="remove()"
          data-testid="remove-instance"
        >
          {{ removing() ? 'Removing…' : label() }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class RemoveInstanceDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly data = inject<Removing>(DIALOG_DATA);
  private readonly store = this.data.store;
  private readonly copies = inject(CopiesService);

  protected readonly instance = this.store.instance()!;
  protected readonly preview = resource({
    loader: () =>
      this.copies.removalOf({ id: this.instance.id, projectId: this.instance.projectId ?? '' }),
  });
  protected readonly found = computed(() =>
    this.preview.hasValue() ? this.preview.value() : null,
  );
  protected readonly groups = computed(() => {
    const what = this.found()!;
    return [
      { title: 'Applications', names: what.applications.map((a) => a.name) },
      {
        title: 'Databases',
        names: what.databases.map((d) => (d.engine ? `${d.name} (${d.engine})` : d.name)),
      },
      {
        title: `Volumes (${what.totalLabel})`,
        names: what.volumes.map((v) => `${v.name} of ${v.applicationName}, ${v.sizeLabel}`),
      },
    ].filter((group) => group.names.length);
  });
  protected readonly removing = signal(false);
  protected readonly lastBackup = signal(this.data.lastBackup);
  protected readonly backsUp = computed(
    () => this.lastBackup() && !!this.found()?.lastBackup?.possible,
  );
  private readonly waits = !!this.instance.lastBackup;
  protected readonly label = computed(() => {
    if (this.backsUp()) return 'Back up, then remove';
    return this.waits ? 'Remove without a last backup' : 'Remove instance';
  });
  protected readonly problem = signal<Problem | null>(null);

  protected wording(error: Error): string {
    return copyErrorText(error.cause ?? error, 'read');
  }

  protected async remove(): Promise<void> {
    if (this.removing() || !this.found()) return;
    this.removing.set(true);
    this.problem.set(null);
    try {
      await this.store.remove(this.found()!.lastBackup ? this.backsUp() : undefined);
      this.ref.close();
    } catch (error) {
      this.problem.set(problemOf(error, 'remove', 'Not removed'));
    } finally {
      this.removing.set(false);
    }
  }
}
