import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { LocalAuthService } from '../services/local-auth.service';
import { AppConfigService } from '../services/app-config.service';
import { VisitEndService } from '../services/visit-end.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const local = inject(LocalAuthService);
  const cfg = inject(AppConfigService);
  const router = inject(Router);

  // If already authenticated, allow through immediately
  if (auth.isUserAuthenticated()) {
    return true;
  }

  // Preserve the attempted URL so the user lands back here after login.
  const door = cfg.simulation ? '/try' : '/login';
  const loginUrl = () => router.createUrlTree([door], { queryParams: { redirect: state.url } });

  // No silent refresh with OIDC: redirect to login, unless the page load found
  // the visit already over, which starts a new one.
  if (cfg.authMode === 'oidc') {
    return inject(VisitEndService).landing() ?? loginUrl();
  }

  // Local mode: try to refresh the access token silently
  const refreshToken = local.getRefreshToken();
  if (!refreshToken) {
    return loginUrl();
  }

  return local.refresh().pipe(
    map(() => {
      auth.refreshAuthState();
      return true as const;
    }),
    catchError((err) => {
      // Only logout if the refresh token is explicitly rejected (401/403).
      // Network errors or 5xx should redirect to login without clearing session.
      const isAuthError =
        err instanceof HttpErrorResponse && (err.status === 401 || err.status === 403);
      if (isAuthError) {
        auth.logout().subscribe();
      }
      return of(loginUrl());
    }),
  );
};
