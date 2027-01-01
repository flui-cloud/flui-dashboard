import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';
import { NameServersChoice } from '../model/name-servers.models';

// Hand-written calls, not part of the generated API client.
export interface NameServerAnswer {
  address: string;
  /** Who runs it, when it is one of the public ones. */
  name: string | null;
  answers: boolean;
}

export interface ServerNames {
  server: string;
  /** False until the server has said which ones it uses. */
  reported: boolean;
  /** Whether it uses what the cluster is set to. */
  follows: boolean | null;
  source: 'addresses' | 'provider' | null;
  nameServers: NameServerAnswer[];
  alsoOverIpv6: NameServerAnswer[];
}

export interface NameServersChange {
  operationId: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  progress: number;
  says: string;
  from: string;
  to: string;
  by: string | null;
  startedAt: string | null;
  endedAt: string | null;
  servers: { name: string; progress: 'waiting' | 'changed' | 'back' | 'not_back' }[];
  notes: string[];
}

export interface NameServersView {
  choice: NameServersChoice | null;
  says: string;
  nameServers: { address: string; name: string | null }[];
  warning: string | null;
  canChange: boolean;
  whyNot: string | null;
  servers: ServerNames[];
  change: NameServersChange | null;
}

export const changeUnderWay = (view: NameServersView | null): boolean =>
  view?.change?.status === 'PENDING' || view?.change?.status === 'IN_PROGRESS';

@Injectable({ providedIn: 'root' })
export class NameServersService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private at(clusterId: string): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/infrastructure/clusters/${encodeURIComponent(clusterId)}/name-servers`;
  }

  get(clusterId: string): Observable<NameServersView> {
    return this.http.get<NameServersView>(this.at(clusterId));
  }

  change(clusterId: string, choice: NameServersChoice): Observable<NameServersView> {
    return this.http.put<NameServersView>(this.at(clusterId), choice);
  }
}
