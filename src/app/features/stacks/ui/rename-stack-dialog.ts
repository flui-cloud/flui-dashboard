import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Injectable, computed, inject, signal } from '@angular/core';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlField } from '../../../ui/patterns/field';
import { FlButton } from '../../../ui/primitives/button';
import { stackErrorText } from '../data/stack-errors';

export interface RenameStackOptions {
  readonly name: string;
  /** Throws what the API answered. */
  readonly save: (name: string) => Promise<void>;
}

@Component({
  selector: 'app-rename-stack-dialog',
  imports: [FlDialog, FlButton, FlField],
  template: `
    <fl-dialog title="Rename stack">
      <fl-field
        label="Name"
        for="rename-stack-name"
        hint="The applications keep their own names."
        [error]="error()"
      >
        <div class="fl-input fl-input--lg">
          <input
            id="rename-stack-name"
            autocomplete="off"
            maxlength="100"
            [value]="data.name"
            (input)="onInput($event)"
            (keydown.enter)="save()"
          />
        </div>
      </fl-field>
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button flButton="primary" type="button" [disabled]="!ready()" (click)="save()">
          {{ saving() ? 'Saving…' : 'Rename' }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class RenameStackDialog {
  protected readonly data = inject<RenameStackOptions>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly name = signal(this.data.name);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly ready = computed(() => {
    const name = this.name().trim();
    return !this.saving() && !!name && name !== this.data.name;
  });

  protected onInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
    this.error.set(null);
  }

  protected async save(): Promise<void> {
    if (!this.ready()) return;
    this.saving.set(true);
    try {
      await this.data.save(this.name().trim());
      this.ref.close();
    } catch (error) {
      this.error.set(stackErrorText(error));
    } finally {
      this.saving.set(false);
    }
  }
}

@Injectable({ providedIn: 'root' })
export class RenameStackService {
  private readonly dialog = inject(Dialog);

  open(options: RenameStackOptions): void {
    this.dialog.open<void, RenameStackOptions>(RenameStackDialog, {
      data: options,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      autoFocus: 'input',
    });
  }
}
