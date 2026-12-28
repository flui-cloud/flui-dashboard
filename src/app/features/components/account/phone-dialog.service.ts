import { Dialog } from '@angular/cdk/dialog';
import { Injectable, inject } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class PhoneDialogService {
  private readonly dialog = inject(Dialog);

  async open(): Promise<void> {
    const { PhoneDialog } = await import('./phone-dialog.component');
    this.dialog.open(PhoneDialog, {
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      ariaLabel: 'Flui on your phone',
    });
  }
}
