import { Clipboard } from '@angular/cdk/clipboard';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ToastService } from '../../../shared/services/toast.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import type { AppModelsStore } from '../data/app-models.store';
import { refusal } from '../data/refusal';

/** For an application that is told its models in its own pages. The key is copied, never written on screen. */
@Component({
  selector: 'app-new-key-dialog',
  imports: [FlAlert, FlButton, FlDialog, FlEmptyState],
  template: `
    <fl-dialog title="A new key to paste">
      @if (masked()) {
        <fl-empty-state
          title="Mask mode is on"
          body="A key opens the models. Turn it off to go on."
        />
      } @else if (made(); as made) {
        <p>Paste them in the application:</p>
        <p class="text-fl-ink-muted">{{ store.access()?.setIn }}</p>
        <div class="flex flex-wrap gap-2">
          @if (made.address; as address) {
            <button flButton type="button" (click)="copy(address, 'The address is copied')">
              Copy the address
            </button>
          }
          <button
            #copyKey
            flButton="primary"
            type="button"
            (click)="copy(made.key ?? '', 'The key is copied')"
            data-testid="copy-key"
          >
            Copy the key
          </button>
        </div>
        <p class="text-fl-body-sm text-fl-ink-muted">
          The key cannot be read again once this is closed.
        </p>
      } @else {
        <p>The key it has now stops working. The new one is pasted by hand in the application.</p>
        @if (problem()) {
          <fl-alert tone="error" title="No new key">{{ problem() }}</fl-alert>
        }
      }
      <ng-container dialogFooter>
        @if (made() || masked()) {
          <button flButton type="button" (click)="ref.close()">Close</button>
        } @else {
          <button flButton="ghost" type="button" [disabled]="busy()" (click)="ref.close()">
            Cancel
          </button>
          <button
            flButton="primary"
            type="button"
            [disabled]="busy()"
            (click)="make()"
            data-testid="make-key"
          >
            Make a new key
          </button>
        }
      </ng-container>
    </fl-dialog>
  `,
})
export class NewKeyDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly store = inject<AppModelsStore>(DIALOG_DATA);
  private readonly clipboard = inject(Clipboard);
  private readonly toast = inject(ToastService);
  protected readonly masked = inject(MaskModeService).enabled;
  protected readonly made = signal<{ address?: string; key?: string } | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly busy = signal(false);
  private readonly injector = inject(Injector);
  private readonly copyKey = viewChild<unknown, ElementRef<HTMLElement>>('copyKey', {
    read: ElementRef,
  });

  constructor() {
    effect(() => {
      if (this.masked()) this.made.set(null);
    });
    inject(DestroyRef).onDestroy(() => this.made.set(null));
  }

  protected async make(): Promise<void> {
    this.busy.set(true);
    // Closed now, the key it has would stop working and the new one would be lost.
    this.ref.disableClose = true;
    this.problem.set(null);
    try {
      this.made.set(await this.store.newKeyToPaste());
      afterNextRender(() => this.copyKey()?.nativeElement.focus(), { injector: this.injector });
    } catch (error) {
      this.problem.set(refusal(error));
    } finally {
      this.ref.disableClose = false;
      this.busy.set(false);
    }
  }

  protected copy(text: string, said: string): void {
    if (this.clipboard.copy(text)) this.toast.showSuccess(said);
    else this.toast.showError('Could not copy it');
  }
}
