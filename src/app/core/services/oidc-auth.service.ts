import { Injectable, inject } from '@angular/core';
import { OAuthService, AuthConfig } from 'angular-oauth2-oidc';
import { Observable, defer, from, throwError } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { AppConfigService } from './app-config.service';
import { AuthService as ApiAuthService } from '../api/api/auth.service';
import { PAGE_NAVIGATOR } from '../utils/page-navigator';
import { WebSessionService } from './web-session.service';

/** The demo's client a visit started with, so the callback, refresh and logout use it. */
export const OIDC_CLIENT_KEY = 'flui:oidc-client';

const VISITOR_SCOPE = 'openid profile email offline_access';

function rememberedVisitorClient(): string | null {
  try {
    const raw = sessionStorage.getItem(OIDC_CLIENT_KEY);
    const parsed = raw ? (JSON.parse(raw) as { visitorClientId?: unknown }) : null;
    return typeof parsed?.visitorClientId === 'string' ? parsed.visitorClientId : null;
  } catch {
    return null;
  }
}

function rememberVisitorClient(clientId: string | null): void {
  try {
    if (clientId)
      sessionStorage.setItem(OIDC_CLIENT_KEY, JSON.stringify({ visitorClientId: clientId }));
    else sessionStorage.removeItem(OIDC_CLIENT_KEY);
  } catch {
    // Without storage the callback cannot tell a visit from a sign-in.
  }
}

/**
 * A demo visit runs its own flow with the identity provider and holds its
 * token. Signing in goes through the API, which keeps the session.
 */
@Injectable({
  providedIn: 'root',
})
export class OidcAuthService {
  private readonly oauthService = inject(OAuthService);
  private readonly cfg = inject(AppConfigService);
  private readonly apiAuth = inject(ApiAuthService);
  private readonly webSession = inject(WebSessionService);
  private readonly navigateAway = inject(PAGE_NAVIGATOR);

  private configure(visitorClientId: string): void {
    const authConfig: AuthConfig = {
      issuer: this.cfg.get().oidcIssuer,
      clientId: visitorClientId,
      redirectUri: globalThis.window.location.origin + '/auth/callback',
      postLogoutRedirectUri: globalThis.window.location.origin + '/login?loggedOut=true',
      responseType: 'code',
      scope: VISITOR_SCOPE,
      useSilentRefresh: false,
    };
    this.oauthService.configure(authConfig);
  }

  /** Picks a visit up again after a reload or the provider's redirect. */
  async init(): Promise<void> {
    const visitorClientId = rememberedVisitorClient();
    if (!visitorClientId) return;
    this.configure(visitorClientId);
    await this.oauthService.loadDiscoveryDocumentAndTryLogin();
  }

  isVisitorSession(): boolean {
    return rememberedVisitorClient() !== null;
  }

  /** Leaves for the identity provider, dropping a visitor's session first. */
  login(options: { returnTo?: string; switchAccount?: boolean } = {}): Observable<void> {
    return defer(() => {
      if (this.isVisitorSession()) this.forgetVisit();
      return this.webSession.start(options);
    }).pipe(
      tap(({ url }) => this.navigateAway(url)),
      map(() => void 0),
    );
  }

  async loginAsVisitor(visitorClientId: string, nonce: string): Promise<void> {
    rememberVisitorClient(visitorClientId);
    this.configure(visitorClientId);
    await this.oauthService.loadDiscoveryDocument();
    this.oauthService.initCodeFlow(undefined, { login_hint: nonce });
  }

  /** Forgets an ended visit here, so neither its tokens nor its cookie are sent again. */
  dropVisit(): void {
    this.forgetVisit();
    this.apiAuth.authControllerOidcLogout().subscribe({ error: () => undefined });
  }

  private forgetVisit(): void {
    rememberVisitorClient(null);
    this.oauthService.logOut(true);
  }

  /** Ends a visit, at the provider as well. */
  logout(): void {
    rememberVisitorClient(null);
    this.apiAuth.authControllerOidcLogout().subscribe({
      complete: () => this.oauthService.logOut(),
      error: () => this.oauthService.logOut(),
    });
  }

  getToken(): string | null {
    return this.oauthService.getAccessToken() || null;
  }

  isAuthenticated(): boolean {
    return this.oauthService.hasValidAccessToken();
  }

  hasRefreshToken(): boolean {
    return !!this.oauthService.getRefreshToken();
  }

  renewToken(): Observable<string> {
    if (!this.hasRefreshToken()) {
      return throwError(() => new Error('No refresh token available'));
    }
    return from(this.oauthService.refreshToken()).pipe(
      map(() => this.oauthService.getAccessToken()),
    );
  }
}
