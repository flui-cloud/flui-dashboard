import { Clipboard } from '@angular/cdk/clipboard';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCopy } from '@ng-icons/lucide';
import { phoneAddress } from '../../../core/utils/phone-address';
import { FlQr } from '../../../ui/patterns/qr';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';

const SAID_FOR_MS = 2000;

/** The way from this screen to a phone: a code to point the camera at, and the address to send. */
@Component({
  selector: 'app-phone-code',
  imports: [FlButton, FlIcon, FlQr],
  providers: [provideIcons({ lucideCheck, lucideCopy })],
  host: { class: 'flex flex-col items-center gap-4 text-center' },
  template: `
    <fl-qr
      [text]="address"
      label="QR code that opens Flui on a phone"
      mark="/icons/flui-mark.svg"
      data-testid="phone-code"
    />
    <p class="m-0 text-fl-body-sm text-fl-ink-secondary">
      Point your phone's camera at the code, then sign in on the phone.
    </p>
    <button flButton type="button" (click)="copy()" data-testid="copy-phone-link">
      <fl-icon [name]="copied() ? 'lucideCheck' : 'lucideCopy'" />
      {{ copied() ? 'Copied' : 'Copy link' }}
    </button>
  `,
})
export class PhoneCode {
  private readonly clipboard = inject(Clipboard);
  protected readonly address = phoneAddress();
  protected readonly copied = signal(false);
  private quiet: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.quiet));
  }

  protected copy(): void {
    if (!this.clipboard.copy(this.address)) return;
    this.copied.set(true);
    clearTimeout(this.quiet);
    this.quiet = setTimeout(() => this.copied.set(false), SAID_FOR_MS);
  }
}
