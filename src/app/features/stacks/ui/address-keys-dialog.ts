import { Clipboard } from '@angular/cdk/clipboard';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ToastService } from '../../../shared/services/toast.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { curlOf } from '../data/address-keys';
import type { AddressKey } from '../data/copies.service';
import { addressKeysErrorText } from '../data/copy-errors';
import type { InstancePageStore } from '../data/instance-page.store';
import { moment } from '../data/instance-view';

/** A key is copied, never written on screen, and is forgotten with the dialog. */
@Component({
  selector: 'app-address-keys-dialog',
  imports: [FlAlert, FlButton, FlDialog, FlEmptyState, FlErrorState, FlLoadingState],
  template: `
    <fl-dialog title="Open it from a script or a test">
      @if (masked()) {
        <fl-empty-state
          title="Mask mode is on"
          body="A key opens an address. Turn it off to go on."
        />
      } @else if (problem()) {
        <fl-error-state
          title="Could not get the keys"
          [compact]="true"
          [reason]="problem()"
          (retry)="ask()"
        />
      } @else if (!keys()) {
        <fl-loading-state [rows]="2" />
      } @else {
        <p>
          Send the cookie with each request. It opens the address as you would: keep it like a
          password.
        </p>
        @if (store.asleep()) {
          <fl-alert title="It is asleep" data-testid="keys-asleep"
            >A script with this key does not wake it. Wake it up first.</fl-alert
          >
        }
        <ul class="flex flex-col divide-y divide-fl-border-subtle">
          @for (key of keys(); track key.url) {
            <li class="flex flex-col gap-1.5 py-3" data-testid="address-key">
              <span class="font-medium">{{ key.component }}</span>
              <span class="fl-mono break-all text-fl-ink-muted">{{ key.url }}</span>
              @if (key.cookie) {
                <span class="flex flex-wrap gap-2">
                  <button flButton size="sm" type="button" (click)="copyCookie(key)">
                    Copy the cookie
                  </button>
                  <button flButton size="sm" type="button" (click)="copyCurl(key)">
                    Copy a curl command
                  </button>
                </span>
                @if (key.until) {
                  <span class="text-fl-body-sm text-fl-ink-muted"
                    >Works until {{ when(key.until) }}.</span
                  >
                }
              } @else {
                <span class="text-fl-body-sm text-fl-ink-muted">{{ key.reason }}</span>
              }
            </li>
          } @empty {
            <li><fl-empty-state title="No address needs a key" /></li>
          }
        </ul>
      }
      <ng-container dialogFooter>
        <button flButton type="button" (click)="ref.close()">Close</button>
      </ng-container>
    </fl-dialog>
  `,
})
export class AddressKeysDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly store = inject<InstancePageStore>(DIALOG_DATA);
  private readonly clipboard = inject(Clipboard);
  private readonly toast = inject(ToastService);
  protected readonly masked = inject(MaskModeService).enabled;
  protected readonly keys = signal<readonly AddressKey[] | null>(null);
  protected readonly problem = signal<string | null>(null);
  private turn = 0;
  protected readonly when = moment;

  constructor() {
    effect(() => {
      if (this.masked()) this.forget();
      else untracked(() => void this.ask());
    });
    inject(DestroyRef).onDestroy(() => this.forget());
  }

  protected async ask(): Promise<void> {
    this.forget();
    const turn = this.turn;
    try {
      const keys = await this.store.addressKeys();
      if (turn === this.turn) this.keys.set(keys);
    } catch (error) {
      if (turn === this.turn) this.problem.set(addressKeysErrorText(error));
    }
  }

  protected copyCookie({ cookie }: AddressKey): void {
    this.copy(cookie!, 'The cookie is copied');
  }

  protected copyCurl({ url, cookie }: AddressKey): void {
    this.copy(curlOf(url, cookie!), 'The command is copied');
  }

  /** An answer still on its way is not kept either. */
  private forget(): void {
    this.turn++;
    this.keys.set(null);
    this.problem.set(null);
  }

  private copy(text: string, said: string): void {
    if (this.clipboard.copy(text)) this.toast.showSuccess(said);
    else this.toast.showError('Could not copy it');
  }
}
