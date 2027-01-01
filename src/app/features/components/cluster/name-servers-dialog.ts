import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import { NameServersChoice } from '../../model/name-servers.models';
import { NameServersService, NameServersView } from '../../service/name-servers.service';
import { NameServersChoiceField } from './name-servers-choice';

export interface NameServersDialogData {
  readonly clusterId: string;
  readonly provider: string | null;
  readonly now: NameServersChoice | null;
}

@Component({
  selector: 'app-name-servers-dialog',
  imports: [FlAlert, FlButton, FlDialog, NameServersChoiceField],
  template: `
    <fl-dialog title="Change the name servers" [wide]="true">
      <div class="fl-stack">
        @if (error(); as said) {
          <fl-alert tone="error" title="Nothing changed">{{ said }}</fl-alert>
        }
        <app-name-servers-choice
          [start]="data.now"
          [provider]="data.provider"
          (chosen)="choice.set($event)"
        />
        <p class="m-0 text-fl-body-sm text-fl-ink-muted">
          Every server tries them first. Nothing restarts, and the old ones come back if names stop
          being found.
        </p>
      </div>
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="primary"
          type="button"
          data-testid="name-servers-save"
          [disabled]="saving() || !choice()"
          (click)="save()"
        >
          {{ saving() ? 'Starting…' : 'Change' }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class NameServersDialog {
  protected readonly ref = inject<DialogRef<NameServersView>>(DialogRef);
  protected readonly data = inject<NameServersDialogData>(DIALOG_DATA);
  private readonly names = inject(NameServersService);

  protected readonly choice = signal<NameServersChoice | null>(this.data.now);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    const choice = this.choice();
    if (!choice) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      this.ref.close(await firstValueFrom(this.names.change(this.data.clusterId, choice)));
    } catch (error) {
      const said = error instanceof HttpErrorResponse ? error.error?.message : null;
      this.error.set(
        typeof said === 'string' ? said : 'The change could not be started. Try again.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
