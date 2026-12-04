import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';
import { isSandboxRefusal } from '../../core/services/sandbox.service';
import { SecurityOverview } from '../model/security-overview.models';

export const SECURITY_REFUSED_MESSAGE =
  'Seeing this page needs the infrastructure or the access section.';

const READ_TIMEOUT_MS = 45_000;

interface ApiErrorShape {
  status?: number;
  name?: string;
  error?: { message?: string | string[] } | string | null;
}

@Injectable({ providedIn: 'root' })
export class SecurityOverviewService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private readonly overviewData = signal<SecurityOverview | null>(null);
  private readonly loadingData = signal(false);
  private readonly refusedData = signal(false);
  private readonly errorData = signal<string | null>(null);

  readonly overview = this.overviewData.asReadonly();
  readonly loading = this.loadingData.asReadonly();
  readonly refused = this.refusedData.asReadonly();
  readonly error = this.errorData.asReadonly();

  async load(): Promise<void> {
    if (this.loadingData()) return;
    this.loadingData.set(true);
    try {
      const overview = await firstValueFrom(
        this.http
          .get<SecurityOverview>(`${this.appConfig.apiBaseUrl}/api/v1/security/overview`)
          .pipe(timeout(READ_TIMEOUT_MS)),
      );
      this.overviewData.set(overview);
      this.errorData.set(null);
      this.refusedData.set(false);
    } catch (err) {
      const shape = err as ApiErrorShape | null;
      if (shape?.status === 403 || isSandboxRefusal(err)) {
        this.refusedData.set(true);
        this.errorData.set(null);
      } else if (shape?.name === 'TimeoutError' || shape?.status === 0) {
        this.errorData.set('The API did not answer in time. What follows may be out of date.');
      } else {
        this.errorData.set(bodyMessage(err) ?? 'Could not read the installation right now.');
      }
    } finally {
      this.loadingData.set(false);
    }
  }

  /** Marks a sign-in address as known, which closes the alert it raised, then reads the page again. */
  async markKnown(id: string): Promise<void> {
    await firstValueFrom(
      this.http
        .post(
          `${this.appConfig.apiBaseUrl}/api/v1/security/access/addresses/${encodeURIComponent(id)}/known`,
          {},
        )
        .pipe(timeout(READ_TIMEOUT_MS)),
    );
    await this.load();
  }

  /** Re-reads the vulnerability file now, bypassing the API's hour-long cache; changes nothing. */
  async check(): Promise<void> {
    if (this.loadingData()) return;
    this.loadingData.set(true);
    try {
      const overview = await firstValueFrom(
        this.http
          .post<SecurityOverview>(`${this.appConfig.apiBaseUrl}/api/v1/security/overview/check`, {})
          .pipe(timeout(READ_TIMEOUT_MS)),
      );
      this.overviewData.set(overview);
      this.errorData.set(null);
    } catch (err) {
      this.errorData.set(bodyMessage(err) ?? 'Could not re-read the vulnerability file.');
    } finally {
      this.loadingData.set(false);
    }
  }
}

function bodyMessage(err: unknown): string | null {
  const body = (err as ApiErrorShape | null)?.error;
  if (!body) return null;
  if (typeof body === 'string') return body || null;
  const message = body.message;
  if (Array.isArray(message)) return message.join('. ');
  return message || null;
}
