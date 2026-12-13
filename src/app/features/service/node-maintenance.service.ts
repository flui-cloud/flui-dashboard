import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';

// Hand-written calls, not part of the generated API client.
export interface NodeMaintenanceRow {
  name: string;
  securityUpdates: boolean | null;
  rebootRequired: boolean | null;
  waitingSince: string | null;
  packages: number | null;
  lastBoot: string | null;
  memoryProtection?: 'on' | 'restart' | 'off' | null;
  marked: boolean;
  schedulable: boolean;
}

export interface NodeMaintenanceView {
  securityUpdates: 'on' | 'off';
  nextWindow: string | null;
  nodes: NodeMaintenanceRow[];
}

@Injectable({ providedIn: 'root' })
export class NodeMaintenanceService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private base(clusterId: string): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/infrastructure/clusters/${encodeURIComponent(clusterId)}`;
  }

  get(clusterId: string): Observable<NodeMaintenanceView> {
    return this.http.get<NodeMaintenanceView>(`${this.base(clusterId)}/node-maintenance`);
  }

  setSecurityUpdates(clusterId: string, enabled: boolean): Observable<NodeMaintenanceView> {
    return this.http.put<NodeMaintenanceView>(`${this.base(clusterId)}/security-updates`, {
      enabled,
    });
  }
}
