import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlField } from '../../../ui/patterns/field';
import { FlButton } from '../../../ui/primitives/button';
import { copyErrorText } from '../data/copy-errors';
import type { InstancePageStore } from '../data/instance-page.store';
import { REOPENING_KEEPS_IT, goesAt, goesSooner, moment, newEnds } from '../data/instance-view';

@Component({
  selector: 'app-extend-instance-dialog',
  imports: [FlButton, FlDialog, FlField],
  template: `
    <fl-dialog title="Extend this instance">
      <fl-field label="It lasts" for="instance-end" [error]="error()">
        <span class="fl-select-wrap">
          <select
            id="instance-end"
            class="fl-select"
            [disabled]="saving()"
            (change)="chosen.set($any($event.target).value)"
          >
            @for (end of ends; track end.expiresAt) {
              <option [value]="end.expiresAt" [selected]="end.expiresAt === chosen()">
                {{ end.label }}
              </option>
            }
          </select>
        </span>
      </fl-field>
      @if (sooner) {
        <p data-testid="goes-sooner">
          Its pull request is closed, so it still goes away on {{ goes }}. {{ reopening }}
        </p>
      } @else {
        <p>It goes away on {{ when() }}.</p>
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="primary"
          type="button"
          [disabled]="saving() || !chosen()"
          (click)="save()"
          data-testid="extend"
        >
          {{ saving() ? 'Saving…' : 'Extend' }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class ExtendInstanceDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly store = inject<InstancePageStore>(DIALOG_DATA);
  protected readonly ends = newEnds(this.store.instance()!);
  protected readonly sooner = goesSooner(this.store.instance()!);
  protected readonly goes = moment(goesAt(this.store.instance()!));
  protected readonly reopening = REOPENING_KEEPS_IT;
  protected readonly chosen = signal(this.ends[0]?.expiresAt ?? '');
  protected readonly when = computed(() => (this.chosen() ? moment(this.chosen()) : ''));
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.store.extend(this.chosen());
      this.ref.close();
    } catch (error) {
      this.error.set(copyErrorText(error, 'change'));
    } finally {
      this.saving.set(false);
    }
  }
}
