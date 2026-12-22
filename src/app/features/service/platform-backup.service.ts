import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';

/** Off-provider DR for the Flui control plane itself ("platform" backup class). */
export const PLATFORM_ENGINE_CLASS = 'platform';

/** The address never leaves the API: only that one is set, and where it goes. */
export interface PlatformHeartbeat {
  set?: boolean;
  host?: string;
}

export interface PlatformHeartbeatStatus {
  state: 'off' | 'beating' | 'withheld' | 'failing';
  lastCheckAt: string | null;
  lastBeatAt: string | null;
  reasons: string[];
}

export interface PlatformPolicyMetadata {
  /** age recipient (age1…) held by the operator; the master can never decrypt its own backup. */
  recipient?: string | null;
  heartbeat?: PlatformHeartbeat | null;
}

export interface PlatformBackupPolicy {
  id: string;
  name: string;
  clusterId?: string | null;
  engineClass: string;
  cronSchedule?: string | null;
  enabled: boolean;
  status: string;
  metadata?: { platform?: PlatformPolicyMetadata | null } | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformJobMetadata {
  databases?: string[];
  zitadelCovered?: boolean;
  insecureDefaults?: string[];
  encryptionKeyFingerprint?: string;
}

export interface PlatformBackupJob {
  id: string;
  policyId?: string | null;
  status: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  errorMessage?: string | null;
  metadata?: PlatformJobMetadata | null;
  createdAt: string;
}

export interface SetPlatformConfigInput {
  recipient: string;
  heartbeatUrl?: string;
  /** Forget the address: the heartbeat stops. */
  clearHeartbeat?: boolean;
}

export interface PlatformReadinessCondition {
  id: string;
  ok: boolean;
  says: string;
  fix?: string;
}

export interface PlatformReadiness {
  ready: boolean;
  checkedAt: string;
  conditions: PlatformReadinessCondition[];
}

export interface PlatformRebuildStep {
  id: string;
  number: number;
  title: string;
  who: 'flui' | 'you';
  irreversible: boolean;
  done: boolean;
  at?: string;
}

export interface PlatformRebuild {
  operationId: string;
  rebuildId: string;
  lostClusterId: string;
  newClusterId: string | null;
  takenAt: string | null;
  completed: boolean;
  startedAt: string | null;
  completedAt: string | null;
  steps: PlatformRebuildStep[];
  next: Omit<PlatformRebuildStep, 'done' | 'at'> | null;
  error: { step: string; message: string; at: string } | null;
}

/**
 * Client for the "platform" backup class — the Flui master's own DR surface.
 *
 * A platform policy dumps the Flui DB + key material to an off-provider bucket;
 * the key bundle is age-encrypted to an OPERATOR-held recipient (the private
 * identity lives offline, so this browser-reachable surface never generates it).
 * `POST /backup-policies/:id/platform-config` is not in the generated client, so
 * this calls the REST API directly — auth + base URL come from the interceptor /
 * AppConfigService (mirrors MigrationService / DnsReplicaService).
 */
@Injectable({ providedIn: 'root' })
export class PlatformBackupService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private url(path: string): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/${path}`;
  }

  /** Set / update the operator recipient + dead-man's-switch heartbeat URL. */
  setPlatformConfig(
    policyId: string,
    input: SetPlatformConfigInput,
  ): Promise<PlatformBackupPolicy> {
    return firstValueFrom(
      this.http.post<PlatformBackupPolicy>(
        this.url(`backup-policies/${policyId}/platform-config`),
        input,
      ),
    );
  }

  /** Whether Flui could be rebuilt from its backup today, as the installation sees it. */
  readiness(): Promise<PlatformReadiness> {
    return firstValueFrom(this.http.get<PlatformReadiness>(this.url('backups/platform/readiness')));
  }

  /** The rebuild this installation came from, when it was made from the backup of a lost one. */
  async rebuild(): Promise<PlatformRebuild | null> {
    const res = await firstValueFrom(
      this.http.get<{ rebuild: PlatformRebuild | null }>(this.url('backups/platform/rebuild')),
    );
    return res?.rebuild ?? null;
  }

  /** Whether the heartbeat is going out now, and why not. */
  async heartbeatStatus(): Promise<PlatformHeartbeatStatus> {
    return firstValueFrom(
      this.http.get<PlatformHeartbeatStatus>(this.url('backup-policies/heartbeat')),
    );
  }

  /** All backup policies of the platform class (engineClass === 'platform'). */
  async listPlatformPolicies(): Promise<PlatformBackupPolicy[]> {
    const policies = await firstValueFrom(
      this.http.get<PlatformBackupPolicy[]>(this.url('backup-policies')),
    );
    return (policies ?? []).filter((p) => p.engineClass === PLATFORM_ENGINE_CLASS);
  }

  /** Most recent job (by finish, else create time) belonging to any of the given policies. */
  async lastPlatformJob(policyIds: string[]): Promise<PlatformBackupJob | null> {
    if (policyIds.length === 0) return null;
    // One request per policy — the route is scoped to a single policyId, no bulk endpoint exists.
    const perPolicy = await Promise.all(
      policyIds.map((id) =>
        firstValueFrom(
          this.http.get<PlatformBackupJob[]>(this.url(`backup-jobs/policy/${id}`)),
        ).catch(() => [] as PlatformBackupJob[]),
      ),
    );
    const mine = perPolicy.flat();
    if (mine.length === 0) return null;
    return mine.reduce(
      (latest, job) => (this.jobTime(job) > this.jobTime(latest) ? job : latest),
      mine[0],
    );
  }

  private jobTime(job: PlatformBackupJob): number {
    const t = new Date(job.finishedAt ?? job.createdAt).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
}
