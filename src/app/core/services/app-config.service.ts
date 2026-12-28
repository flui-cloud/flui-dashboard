import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError, timer } from 'rxjs';
import { tap, map, catchError, retry, switchMap, timeout } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AppConfig, CertificateMode } from '../model/app-config.model';

interface RawConfig {
  apiBaseUrl?: string;
  wsUrl?: string;
  authMode?: 'local' | 'oidc';
  oidcIssuer?: string;
  oidcClientId?: string;
  certificateMode?: string;
  simulation?: boolean;
}

interface ApiAuthConfig {
  authMode?: string;
  issuer?: string;
  clientId?: string;
  cliClientId?: string;
  visitorClientId?: string;
  turnstileSiteKey?: string;
}

/** How an anonymous visitor enters the demo; empty when this instance has no visitors. */
export interface VisitorEntry {
  clientId: string | null;
  turnstileSiteKey: string | null;
}

const VALID_CERT_MODES: ReadonlySet<CertificateMode> = new Set([
  'staging',
  'preflight',
  'production',
]);

@Injectable({
  providedIn: 'root',
})
export class AppConfigService {
  private readonly http = inject(HttpClient);

  private readonly config: AppConfig = {
    apiBaseUrl: environment.apiBaseUrl,
    wsUrl: environment.wsUrl,
    authMode: 'local',
    oidcIssuer: '',
    oidcClientId: '',
    certificateMode: 'production',
    simulation: false,
  };

  load(): Observable<void> {
    return this.http.get<RawConfig>('/assets/config.json').pipe(
      // Without an answer the defaults would send this page to the wrong API for good.
      retry({
        delay: (e: unknown, times) =>
          e instanceof HttpErrorResponse && e.status === 0
            ? timer(Math.min(times * 1000, 5000))
            : throwError(() => e),
      }),
      catchError(() => of({} as RawConfig)),
      tap((raw) => {
        if (raw.apiBaseUrl) {
          this.config.apiBaseUrl = raw.apiBaseUrl;
          // If wsUrl is not explicitly provided, derive it from apiBaseUrl
          if (!raw.wsUrl) {
            this.config.wsUrl = raw.apiBaseUrl;
          }
        }
        if (raw.wsUrl) {
          this.config.wsUrl = raw.wsUrl;
        }
        if (raw.authMode) {
          this.config.authMode = raw.authMode;
        }
        if (raw.oidcIssuer !== undefined) {
          this.config.oidcIssuer = raw.oidcIssuer;
        }
        if (raw.oidcClientId !== undefined) {
          this.config.oidcClientId = raw.oidcClientId;
        }
        if (raw.certificateMode && VALID_CERT_MODES.has(raw.certificateMode as CertificateMode)) {
          this.config.certificateMode = raw.certificateMode as CertificateMode;
        }
        this.config.simulation = raw.simulation === true;
      }),
      switchMap(() => this.alignOidcWithApi()),
      map(() => void 0),
    );
  }

  /**
   * The API only accepts tokens from its own issuer and client, so those win
   * over config.json, which can lag behind a domain move. config.json still
   * stands when the API cannot be reached.
   */
  private alignOidcWithApi(): Observable<void> {
    if (this.config.authMode !== 'oidc') {
      return of(void 0);
    }
    return this.fetchApiAuthConfig().pipe(
      tap((api) => {
        if (api.issuer) {
          this.config.oidcIssuer = api.issuer;
        }
        if (api.clientId) {
          this.config.oidcClientId = api.clientId;
        }
      }),
      map(() => void 0),
    );
  }

  visitorEntry(): Observable<VisitorEntry> {
    if (this.config.authMode !== 'oidc') {
      return of({ clientId: null, turnstileSiteKey: null });
    }
    return this.fetchApiAuthConfig().pipe(
      map((api) => ({
        clientId: api.visitorClientId || null,
        turnstileSiteKey: api.turnstileSiteKey || null,
      })),
    );
  }

  private fetchApiAuthConfig(): Observable<ApiAuthConfig> {
    return this.http.get<ApiAuthConfig>(`${this.config.apiBaseUrl}/api/v1/auth/config`).pipe(
      timeout(5000),
      map((api) => api ?? {}),
      catchError(() => of({} as ApiAuthConfig)),
    );
  }

  get(): AppConfig {
    return this.config;
  }

  get apiBaseUrl(): string {
    return this.config.apiBaseUrl;
  }

  get wsUrl(): string {
    return this.config.wsUrl;
  }

  get authMode(): 'local' | 'oidc' {
    return this.config.authMode;
  }

  get oidcIssuer(): string {
    return this.config.oidcIssuer;
  }

  get oidcClientId(): string {
    return this.config.oidcClientId;
  }

  get certificateMode(): CertificateMode {
    return this.config.certificateMode;
  }

  get simulation(): boolean {
    return this.config.simulation;
  }
}
