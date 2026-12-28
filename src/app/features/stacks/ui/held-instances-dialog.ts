import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import { HeldInstance } from '../data/held-instances';
import { HeldInstancesList } from './held-instances-list';

export interface HeldInstancesQuestion {
  /** The project or the stack that goes. */
  readonly name: string;
  readonly held: readonly HeldInstance[];
  readonly confirmLabel: string;
}

/** Agreeing to delete something is not agreeing to lose these: they are asked about on their own. */
@Component({
  selector: 'app-held-instances-dialog',
  imports: [FlAlert, FlButton, FlDialog, HeldInstancesList],
  template: `
    <fl-dialog
      [title]="data.name + (one ? ' has a temporary instance' : ' has temporary instances')"
    >
      <app-held-instances-list [held]="data.held" />
      <fl-alert tone="warning" [title]="one ? 'It is removed too' : 'They are removed too'">
        The data inside {{ one ? 'it' : 'them' }} cannot be recovered.
      </fl-alert>
      <div class="fl-field">
        <label class="fl-field__label" for="held-instances-name">
          Type <span class="fl-mono">{{ data.name }}</span> to confirm
        </label>
        <div class="fl-input fl-input--lg">
          <input
            id="held-instances-name"
            autocomplete="off"
            spellcheck="false"
            (input)="typed.set($any($event.target).value)"
          />
        </div>
      </div>
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close(false)">Cancel</button>
        <button
          flButton="danger"
          type="button"
          [disabled]="typed().trim() !== data.name.trim()"
          (click)="ref.close(true)"
          data-testid="remove-held-instances"
        >
          {{ data.confirmLabel }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class HeldInstancesDialog {
  protected readonly data = inject<HeldInstancesQuestion>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly one = this.data.held.length === 1;
  protected readonly typed = signal('');
}

@Injectable({ providedIn: 'root' })
export class HeldInstancesConfirm {
  private readonly dialog = inject(Dialog);

  async ask(question: HeldInstancesQuestion): Promise<boolean> {
    const ref = this.dialog.open<boolean, HeldInstancesQuestion>(HeldInstancesDialog, {
      data: question,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      role: 'alertdialog',
      autoFocus: 'first-tabbable',
    });
    return (await firstValueFrom(ref.closed)) === true;
  }
}
