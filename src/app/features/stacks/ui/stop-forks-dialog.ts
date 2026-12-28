import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { ToastService } from '../../../shared/services/toast.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import type { Delivery } from '../data/previews-draft';
import { needsAHand, previewErrorText } from '../data/previews-view';
import type { SavedForks } from '../data/previews.service';
import type { PreviewsStore } from '../data/previews.store';
import { DeliveryChoice } from './delivery-choice';
import { PreviewsSaved } from './previews-saved';

@Component({
  selector: 'app-stop-forks-dialog',
  imports: [DeliveryChoice, FlAlert, FlButton, FlDialog, PreviewsSaved],
  template: `
    @if (saved(); as done) {
      <fl-dialog title="Pull requests from forks are stopped" [wide]="true">
        <app-previews-saved [saved]="done" />
        <ng-container dialogFooter>
          <button flButton="primary" type="button" (click)="ref.close()">Close</button>
        </ng-container>
      </fl-dialog>
    } @else {
      <fl-dialog title="Stop pull requests from forks?" [wide]="true">
        <p>
          None is built or gets an instance from now on, until an administrator allows them again.
        </p>
        <p data-testid="forks-there">{{ there }}</p>
        <p>Their workflow is taken out of the repositories:</p>
        <app-delivery-choice [(delivery)]="delivery" />
        @if (error(); as message) {
          <fl-alert tone="error" title="It did not work">{{ message }}</fl-alert>
        }
        <ng-container dialogFooter>
          <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
          <button
            flButton="primary"
            type="button"
            [disabled]="working()"
            (click)="stop()"
            data-testid="confirm-stop-forks"
          >
            {{ working() ? 'Stopping…' : 'Stop' }}
          </button>
        </ng-container>
      </fl-dialog>
    }
  `,
})
export class StopForksDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly store = inject<PreviewsStore>(DIALOG_DATA);
  private readonly toast = inject(ToastService);

  protected readonly delivery = signal<Delivery>('push');
  protected readonly working = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saved = signal<SavedForks | null>(null);
  protected readonly there = `The instances there are now stay until ${
    this.store.now()?.remove ? 'their pull request is closed, ' : ''
  }they end or somebody removes them.`;

  protected async stop(): Promise<void> {
    this.working.set(true);
    this.error.set(null);
    try {
      const done = await this.store.stopForks(this.delivery());
      if (needsAHand({ ...done, problem: null })) {
        this.saved.set(done);
        return;
      }
      this.toast.showSuccess('Pull requests from forks are stopped');
      this.ref.close();
    } catch (error) {
      this.error.set(previewErrorText(error, 'change'));
    } finally {
      this.working.set(false);
    }
  }
}
