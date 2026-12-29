import { Injectable, computed, inject, signal } from '@angular/core';
import { EMPTY, Observable, from, of } from 'rxjs';
import { concatMap, tap, map, catchError, finalize, share, switchMap } from 'rxjs/operators';
import { AppConfigService } from './app-config.service';
import { LocalAuthService } from './local-auth.service';
import { OidcAuthService } from './oidc-auth.service';
import { AuthService as ApiAuthService } from '../api/api/auth.service';
import { forgetThisDevice } from '../utils/push-device';
import { PAGE_NAVIGATOR } from '../utils/page-navigator';
import { WebSessionService, isNoAnswer } from './web-session.service';

interface AuthMeResponse {
  userId?: string;
  sub?: string;
  email?: string;
  displayName?: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  isAdmin?: boolean;
  roles?: Record<string, unknown>;
}

export interface UserProfile {
  userId: string;
  email: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  isAdmin: boolean;
  roles: Record<string, unknown>;
}

/** `unknown`: nobody answered, which is not the same as being signed out. */
export type SignInState = 'in' | 'out' | 'unknown';

export const SIGNED_OUT_PAGE = '/login?loggedOut=true';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly cfg = inject(AppConfigService);
  private readonly local = inject(LocalAuthService);
  private readonly oidc = inject(OidcAuthService);
  private readonly apiAuth = inject(ApiAuthService);
  private readonly webSession = inject(WebSessionService);
  private readonly navigateAway = inject(PAGE_NAVIGATOR);

  private readonly _state = signal<SignInState>('out');
  readonly state = this._state.asReadonly();
  readonly isAuthenticated = computed(() => this._state() === 'in');

  private readonly _reached = signal(true);
  /** Whether Flui answered the last time it was asked who is signed in. */
  readonly reached = this._reached.asReadonly();

  private readonly _currentUser = signal<UserProfile | null>(null);
  readonly currentUser = this._currentUser.asReadonly();

  private asking: Observable<void> | null = null;

  private get isOidc(): boolean {
    return this.cfg.authMode === 'oidc';
  }

  /** Demo visits hold their own token; everybody else has a session at the API. */
  holdsToken(): boolean {
    return this.isOidc ? this.oidc.isVisitorSession() : this.cfg.simulation;
  }

  /**
   * Refresh the reactive signal from the token a visit holds.
   * Call this after a visit starts or on app init.
   */
  refreshAuthState(): void {
    if (this.holdsToken()) this._state.set(this.isUserAuthenticated() ? 'in' : 'out');
  }

  /**
   * Update the user's display name (local mode only).
   * Reloads the user profile afterward so signals update.
   */
  updateProfile(name: string): Observable<void> {
    return this.apiAuth.authControllerUpdateMe({ name }).pipe(
      map(() => void 0),
      switchMap(() => this.loadCurrentUser()),
    );
  }

  /** Who is signed in, asked to the API. Never fails: the answer is in `state`. */
  loadCurrentUser(): Observable<void> {
    this.asking ??= this.apiAuth.authControllerMe().pipe(
      tap((profile: AuthMeResponse) => {
        this._reached.set(true);
        this._currentUser.set({
          userId: profile.userId ?? profile.sub ?? '',
          email: profile.email ?? '',
          name: profile.displayName ?? profile.name ?? profile.email ?? '',
          firstName: profile.firstName ?? undefined,
          lastName: profile.lastName ?? undefined,
          displayName: profile.displayName ?? undefined,
          isAdmin: profile.isAdmin ?? false,
          roles: profile.roles ?? {},
        });
        this._state.set('in');
      }),
      map(() => void 0),
      catchError((error: unknown) => {
        this._reached.set(!isNoAnswer(error));
        if (!isNoAnswer(error)) {
          this._currentUser.set(null);
          if (!this.holdsToken()) this._state.set('out');
        } else if (!this._currentUser() && !this.holdsToken()) {
          this._state.set('unknown');
        }
        return of(void 0);
      }),
      finalize(() => (this.asking = null)),
      share(),
    );
    return this.asking;
  }

  /** The address to go to when an identity provider signs people in; nothing with a password. */
  login(email?: string, password?: string): Observable<void> {
    if (this.isOidc) return this.oidc.login();
    return this.webSession
      .password(email!, password!)
      .pipe(switchMap(() => this.loadCurrentUser()));
  }

  /** For somebody who is signed in, in a way that does not open everything any more. */
  signInAgain(returnTo: string): Observable<void> {
    return this.isOidc ? this.oidc.login({ returnTo }) : this.logout();
  }

  /** Leaves the page: nothing the person had on screen or in memory stays. */
  logout(): Observable<void> {
    if (this.holdsToken()) {
      this.forget();
      if (this.isOidc) {
        this.oidc.logout();
        return EMPTY;
      }
      return this.local.logoutApi().pipe(tap(() => this.navigateAway(SIGNED_OUT_PAGE)));
    }
    return this.webSession.end().pipe(
      concatMap((ended) => from(forgetThisDevice()).pipe(map(() => ended))),
      tap(({ url }) => {
        this.forget();
        this.navigateAway(url ?? SIGNED_OUT_PAGE);
      }),
      map(() => void 0),
    );
  }

  /** Only a visit has one: a signed-in person's credential never reaches this page. */
  getToken(): string | null {
    if (!this.holdsToken()) return null;
    return this.isOidc ? this.oidc.getToken() : this.local.getToken();
  }

  isUserAuthenticated(): boolean {
    if (!this.holdsToken()) return this._state() === 'in';
    return this.isOidc ? this.oidc.isAuthenticated() : this.local.isAuthenticated();
  }

  private forget(): void {
    this._currentUser.set(null);
    this._state.set('out');
  }
}
