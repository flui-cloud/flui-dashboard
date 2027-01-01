import { Dialog } from '@angular/cdk/dialog';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PermissionService } from '../../../../core/services/permission.service';
import { ConfirmService } from '../../../../ui/overlays/confirm';
import { BackupDestination } from '../../../model/backup.models';
import { isOwnStorage } from '../../../model/destination-forget.models';
import { BackupService } from '../../../service/backup.service';
import { ForgetDestinationDialog } from './forget-destination-dialog';

/** Own storage is left with its files; storage Flui made is deleted once it is empty. */
@Injectable({ providedIn: 'root' })
export class DestinationRemovalService {
  private readonly dialog = inject(Dialog);
  private readonly confirm = inject(ConfirmService);
  private readonly backup = inject(BackupService);
  private readonly permissions = inject(PermissionService);

  label(destination: BackupDestination): string {
    return this.forgets(destination) ? 'Remove from Flui' : 'Delete destination';
  }

  /** True once the destination is gone. */
  async remove(destination: BackupDestination): Promise<boolean> {
    return this.forgets(destination) ? this.forget(destination) : this.delete(destination);
  }

  private forgets(destination: BackupDestination): boolean {
    return isOwnStorage(destination) && this.permissions.can('cluster:destroy');
  }

  private async forget(destination: BackupDestination): Promise<boolean> {
    const ref = this.dialog.open<boolean, BackupDestination>(ForgetDestinationDialog, {
      data: destination,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      role: 'alertdialog',
      autoFocus: 'dialog',
    });
    return (await firstValueFrom(ref.closed)) === true;
  }

  private async delete(destination: BackupDestination): Promise<boolean> {
    const confirmed = await this.confirm.confirm({
      title: `Delete ${destination.name}?`,
      body: 'Flui stops using this storage. Policies that write to it must be removed first.',
      confirmLabel: 'Delete destination',
      destructive: true,
      typeToConfirm: destination.name,
    });
    return confirmed ? this.backup.deleteDestination(destination.id) : false;
  }
}
