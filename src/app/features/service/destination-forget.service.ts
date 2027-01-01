import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { BackupsService } from '../../core/api/api/backups.service';
import { AppConfigService } from '../../core/services/app-config.service';
import { DestinationForgetPlan, KeptDestination } from '../model/destination-forget.models';
import { BackupService } from './backup.service';

@Injectable({ providedIn: 'root' })
export class DestinationForgetService {
  private readonly api = inject(BackupsService);
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly backup = inject(BackupService);

  /** What Flui still remembers of the storages it was told to forget. */
  readonly kept = signal<KeptDestination[]>([]);

  plan(id: string): Promise<DestinationForgetPlan> {
    return firstValueFrom(this.api.backupDestinationsControllerForgetPlan(id));
  }

  /** Flui stops using the storage; its files stay. For good, the password goes too. */
  async forget(id: string, forGood = false): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.url}/${id}/forget`, { params: forGood ? { forGood } : {} }),
    );
    this.backup.dropDestination(id);
    await this.loadKept();
  }

  /** The page works without this list, so a failed read leaves it as it was. */
  async loadKept(): Promise<void> {
    try {
      this.kept.set(
        (await firstValueFrom(this.http.get<KeptDestination[]>(`${this.url}/kept`))) ?? [],
      );
    } catch {
      return;
    }
  }

  async deleteKept(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.url}/kept/${id}`));
    this.kept.update((list) => list.filter((k) => k.id !== id));
  }

  private get url(): string {
    return `${this.config.apiBaseUrl}/api/v1/backup-destinations`;
  }
}
