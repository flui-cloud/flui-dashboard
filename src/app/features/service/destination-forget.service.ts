import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { BackupsService } from '../../core/api/api/backups.service';
import { DestinationForgetPlan } from '../model/destination-forget.models';
import { BackupService } from './backup.service';

@Injectable({ providedIn: 'root' })
export class DestinationForgetService {
  private readonly api = inject(BackupsService);
  private readonly backup = inject(BackupService);

  plan(id: string): Promise<DestinationForgetPlan> {
    return firstValueFrom(this.api.backupDestinationsControllerForgetPlan(id));
  }

  /** Flui stops knowing the storage; its files stay. */
  async forget(id: string): Promise<void> {
    await firstValueFrom(this.api.backupDestinationsControllerForget(id));
    this.backup.dropDestination(id);
  }
}
