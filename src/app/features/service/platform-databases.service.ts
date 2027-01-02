import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';

// Hand-written calls, not part of the generated API client.
export interface DatabasesMove {
  state: 'checking' | 'moving' | 'moved' | 'refused' | 'back' | 'stuck';
  says: string;
  startedAt: string | null;
  changedAt: string | null;
}

export interface PlatformDatabasesView {
  place: 'server' | 'shared' | 'unknown';
  says: string;
  canMove: boolean;
  whyNot: string | null;
  move: DatabasesMove | null;
  /** Files a move left on the shared volume. */
  earlierCopies: boolean;
  lastBackupAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class PlatformDatabasesService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private get at(): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/platform/databases`;
  }

  get(): Observable<PlatformDatabasesView> {
    return this.http.get<PlatformDatabasesView>(this.at);
  }

  move(): Observable<PlatformDatabasesView> {
    return this.http.post<PlatformDatabasesView>(`${this.at}/move`, {});
  }

  dropEarlierCopies(): Observable<PlatformDatabasesView> {
    return this.http.delete<PlatformDatabasesView>(`${this.at}/earlier-copies`);
  }
}
