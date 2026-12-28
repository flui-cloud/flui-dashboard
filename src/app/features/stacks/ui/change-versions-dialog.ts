import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import { VersionChoices, isHalfSaid, versionsOf } from '../data/copy-draft';
import { Problem, problemOf } from '../data/copy-errors';
import { stopsToSave } from '../data/instance-data-view';
import { moment } from '../data/instance-view';
import type { InstancePageStore } from '../data/instance-page.store';
import { CopyVersionsEditor } from './copy-versions-editor';
import { WaitingBackups } from './waiting-backups';

@Component({
  selector: 'app-change-versions-dialog',
  imports: [CopyVersionsEditor, FlAlert, FlButton, FlDialog, WaitingBackups],
  template: `
    <fl-dialog title="Change versions" [wide]="true">
      @if (masked()) {
        <fl-alert title="Mask mode is on">
          Names are hidden, so versions cannot be changed. Turn it off to do it.
        </fl-alert>
      } @else {
        <p>
          The components you change start again{{
            newBackups?.length ? '' : ' on the data they have'
          }}. Only versions already built can be used.
        </p>
        <app-waiting-backups doing="Changing versions" [backups]="newBackups" />
        <app-copy-versions-editor
          class="-mx-4 block"
          currentLabel="Keep its version"
          [components]="components"
          [choices]="choices()"
          [live]="true"
          [disabled]="saving()"
          (chosen)="set($event.component, $event.choice)"
        />
        @if (needsCheck) {
          <label class="fl-check">
            <input
              type="checkbox"
              [checked]="checked()"
              (change)="checked.set($any($event.target).checked)"
              data-testid="data-checked"
            />
            I looked at its data and it is good
          </label>
        }
        @if (offersSaving()) {
          <label class="fl-check">
            <input
              type="checkbox"
              [checked]="saves()"
              [disabled]="saving()"
              (change)="saves.set($any($event.target).checked)"
              data-testid="save-data"
            />
            Save its data first
          </label>
          <p class="text-fl-body-sm text-fl-ink-muted">{{ whySave }}</p>
          @if (saves()) {
            <fl-alert
              tone="warning"
              title="All of it stops while its data is saved"
              data-testid="stops-to-save"
            >
              <p>{{ stops }}</p>
              @if (data.notKept.length) {
                <ul class="mt-2 flex list-disc flex-col gap-1 pl-4" data-testid="not-kept">
                  @for (line of data.notKept; track $index) {
                    <li>{{ line }}</li>
                  }
                </ul>
              }
            </fl-alert>
          }
        }
        @if (error(); as message) {
          <fl-alert tone="error" [title]="message.title">{{ message.text }}</fl-alert>
        }
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="primary"
          type="button"
          [disabled]="!ready()"
          (click)="save()"
          data-testid="change-versions"
        >
          {{ saving() ? 'Starting…' : 'Change versions' }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class ChangeVersionsDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly store = inject<InstancePageStore>(DIALOG_DATA);
  protected readonly masked = inject(MaskModeService).enabled;
  protected readonly components = this.store.instance()!.components.map((c) => c.name);
  protected readonly needsCheck = this.store.instance()!.state === 'needs_check';

  protected readonly data = this.store.instance()!.data;
  protected readonly newBackups = this.store.instance()!.newBackups;
  protected readonly stops = stopsToSave(this.data);
  private readonly savable = resource({ loader: () => this.store.canSaveData() });
  protected readonly offersSaving = computed(() => this.savable.hasValue() && this.savable.value());
  protected readonly saves = signal(false);
  protected readonly whySave = this.store.savedAt()
    ? `So you can go back to it. It replaces what was saved on ${moment(this.store.savedAt()!)}.`
    : 'So you can go back to it if a new version damages it.';

  protected readonly choices = signal<VersionChoices>({});
  protected readonly checked = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<Problem | null>(null);
  protected readonly ready = computed(
    () =>
      !this.saving() &&
      !this.masked() &&
      versionsOf(this.choices()).length > 0 &&
      !isHalfSaid(this.choices()) &&
      (!this.needsCheck || this.checked()),
  );

  protected set(component: string, choice: VersionChoices[string]): void {
    this.choices.update((all) => ({ ...all, [component]: choice }));
    this.error.set(null);
  }

  protected async save(): Promise<void> {
    if (!this.ready()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.store.changeVersions(versionsOf(this.choices()), {
        dataChecked: this.needsCheck,
        saveData: this.offersSaving() && this.saves(),
      });
      this.ref.close();
    } catch (error) {
      this.error.set(problemOf(error, 'change', 'Nothing changed'));
    } finally {
      this.saving.set(false);
    }
  }
}
