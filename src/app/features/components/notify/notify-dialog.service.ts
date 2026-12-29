import { Dialog } from '@angular/cdk/dialog';
import { Injectable, inject } from '@angular/core';
import { NotifyAbout } from '../../../core/services/notify-choices.service';

export interface NotifySubject {
  readonly about: NotifyAbout;
  readonly id: string;
}

@Injectable({ providedIn: 'root' })
export class NotifyDialogService {
  private readonly dialog = inject(Dialog);

  async open(about: NotifyAbout, id: string): Promise<void> {
    const { NotifyDialog } = await import('./notify-dialog.component');
    this.dialog.open<unknown, NotifySubject>(NotifyDialog, {
      data: { about, id },
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      ariaLabel: 'Notifications',
    });
  }

  /** From something that happened: its application, or the project when that is all it names. */
  openFor(of: { applicationId?: string; projectId?: string }): Promise<void> {
    if (of.applicationId) return this.open('application', of.applicationId);
    return of.projectId ? this.open('project', of.projectId) : Promise.resolve();
  }
}
