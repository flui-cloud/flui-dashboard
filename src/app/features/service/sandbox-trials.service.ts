import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';

export type TrialState = 'waitlisted' | 'invited' | 'waiting' | 'active' | 'ended';

export interface SandboxTrial {
  id: string;
  email: string | null;
  userId: string | null;
  state: TrialState;
  cohort: 'standard' | 'early';
  days: number;
  startedAt: string | null;
  endsAt: string | null;
  endedAt: string | null;
  daysLeft: number;
  graceEndsAt: string | null;
  invitedAt: string | null;
  /** Absent on an older instance, like the three below. */
  invitationEndsAt?: string | null;
  suspendedAt?: string | null;
  suspendedReason?: string | null;
  closedAt?: string | null;
  note: string | null;
  remindersSent: number[];
  endNotice: 'sent' | 'pending' | 'unreachable' | null;
  lastSeenAt: string | null;
  area: string | null;
  areaExpiresAt: string | null;
  changes: number;
}

export interface TrialInvitation {
  email: string;
  early?: boolean;
  days?: number;
  note?: string;
}

/** The demo guests' trials, from the operator's side. */
@Injectable({ providedIn: 'root' })
export class SandboxTrialsService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private get base(): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/sandbox/trials`;
  }

  list(): Observable<SandboxTrial[]> {
    return this.http.get<SandboxTrial[]>(this.base);
  }

  invite(input: TrialInvitation): Observable<{ trial: SandboxTrial; mailed: boolean }> {
    return this.http.post<{ trial: SandboxTrial; mailed: boolean }>(
      `${this.base}/invitations`,
      input,
    );
  }

  extend(
    ref: string,
    change: { days?: number; until?: string; note?: string },
  ): Observable<SandboxTrial> {
    return this.http.post<SandboxTrial>(`${this.base}/${encodeURIComponent(ref)}/extend`, change);
  }

  suspend(ref: string, reason: string): Observable<SandboxTrial> {
    return this.http.post<SandboxTrial>(`${this.base}/${encodeURIComponent(ref)}/suspend`, {
      reason,
    });
  }

  resume(ref: string): Observable<SandboxTrial> {
    return this.http.post<SandboxTrial>(`${this.base}/${encodeURIComponent(ref)}/resume`, {});
  }

  end(ref: string, note?: string): Observable<SandboxTrial> {
    return this.http.post<SandboxTrial>(
      `${this.base}/${encodeURIComponent(ref)}/end`,
      note ? { note } : {},
    );
  }
}
