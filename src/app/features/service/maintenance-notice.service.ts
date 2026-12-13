import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';

// Hand-written call, not part of the generated API client.
export interface MaintenanceNotice {
  clusterId: string;
  state: 'upcoming' | 'open';
  opensAt: string;
  closesAt: string;
  timezone: string;
  planned: string[];
  apps: { id: string; name: string }[];
  effect: string;
  says: string;
}

@Injectable({ providedIn: 'root' })
export class MaintenanceNoticeService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  list(): Observable<MaintenanceNotice[]> {
    return this.http.get<MaintenanceNotice[]>(
      `${this.appConfig.apiBaseUrl}/api/v1/maintenance/notices`,
    );
  }
}
