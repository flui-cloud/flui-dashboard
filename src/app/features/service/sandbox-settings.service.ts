import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';

export type SettingSource = 'set' | 'environment';

export interface SandboxSettings {
  enabled: boolean;
  acceptingClaims: boolean;
  acceptingClaimsSource: SettingSource;
  clusterId: string | null;
  clusterName: string | null;
  clusterStatus?: string | null;
  clusterSource: SettingSource;
  maxSlots: number;
  maxSlotsSource: SettingSource;
  /** Absent on an older installation, null while the cluster cannot be read. */
  slotsInMemory?: number | null;
  claimedAreas: number;
  trialRequestUrl?: string | null;
  trialRequestUrlSource?: SettingSource;
  trialRequestToken?: boolean;
  trialRequestTokenSource?: SettingSource;
  updatedAt: string | null;
}

/** Pause, number of areas and cluster of the demo, changed without a restart. */
@Injectable({ providedIn: 'root' })
export class SandboxSettingsService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private get base(): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/sandbox/settings`;
  }

  get(): Observable<SandboxSettings> {
    return this.http.get<SandboxSettings>(this.base);
  }

  /** Null hands a setting back to the environment. */
  update(change: {
    acceptingClaims?: boolean | null;
    maxSlots?: number | null;
    trialRequestUrl?: string | null;
    trialRequestToken?: string | null;
  }): Observable<SandboxSettings> {
    return this.http.patch<SandboxSettings>(this.base, change);
  }

  setCluster(clusterId: string | null, force = false): Observable<SandboxSettings> {
    return this.http.put<SandboxSettings>(`${this.base}/cluster`, {
      clusterId,
      ...(force ? { force: true } : {}),
    });
  }
}
