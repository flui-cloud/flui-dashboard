import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';

// Hand-written calls, not part of the generated API client.
export interface SshKey {
  type: string;
  fingerprint: string;
  comment?: string;
  usable: boolean;
  lastLogin?: string;
}

export interface SshAccessNode {
  name: string;
  nodeId: string;
  address?: string;
  port?: number;
  user?: string;
  reachable: boolean;
  problem?: string;
  passwordLogin: 'on' | 'off' | 'unknown';
  rootLogin: 'password' | 'keys' | 'off' | 'unknown';
  fluiRule: boolean;
  personalKeys: SshKey[];
  sshFrom?: 'flui-only' | 'everyone';
}

export interface SshAccessView {
  clusterId: string;
  ownServers: boolean;
  passwordLogin: 'on' | 'off' | 'mixed' | 'unknown';
  withoutPersonalKey: string[];
  keyNotTried: string[];
  nodes: SshAccessNode[];
}

export interface PasswordOffConsent {
  withoutPersonalKey?: boolean;
  withoutTriedKey?: boolean;
}

export interface SshAccessChange {
  fingerprint?: string;
  nodes: { name: string; outcome: 'changed' | 'unchanged' | 'failed'; problem?: string }[];
}

@Injectable({ providedIn: 'root' })
export class SshAccessService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private base(clusterId: string): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/infrastructure/clusters/${encodeURIComponent(clusterId)}/ssh-access`;
  }

  get(clusterId: string): Observable<SshAccessView> {
    return this.http.get<SshAccessView>(this.base(clusterId));
  }

  addKey(clusterId: string, publicKey: string): Observable<SshAccessChange> {
    return this.http.post<SshAccessChange>(`${this.base(clusterId)}/keys`, { publicKey });
  }

  setPasswordLogin(
    clusterId: string,
    allowed: boolean,
    consent: PasswordOffConsent = {},
  ): Observable<SshAccessChange> {
    return this.http.put<SshAccessChange>(`${this.base(clusterId)}/password-login`, {
      allowed,
      ...(consent.withoutPersonalKey ? { withoutPersonalKey: true } : {}),
      ...(consent.withoutTriedKey ? { withoutTriedKey: true } : {}),
    });
  }
}
