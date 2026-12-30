import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { ClusterLeftoversDto } from '../../core/api/model/clusterLeftoversDto';
import type { LeftoverDto } from '../../core/api/model/leftoverDto';
import type { LeftoversDto } from '../../core/api/model/leftoversDto';
import { AppConfigService } from '../../core/services/app-config.service';

export type ClusterLeftovers = ClusterLeftoversDto;
export type Leftover = LeftoverDto;

/** What deletions left on a cluster. It can only be read: Flui removes nothing of it. */
@Injectable({ providedIn: 'root' })
export class ClusterLeftoversService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  async of(clusterId: string): Promise<ClusterLeftovers> {
    const { clusters } = await firstValueFrom(
      this.http.get<LeftoversDto>(`${this.appConfig.apiBaseUrl}/api/v1/infrastructure/leftovers`, {
        params: { clusterId },
      }),
    );
    const found = clusters.find((c) => c.clusterId === clusterId);
    if (!found) throw new Error('Flui did not say anything about this cluster');
    return found;
  }
}
