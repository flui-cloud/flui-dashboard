import { inject } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { BehaviorSubject, Observable, throwError } from 'rxjs';
import { catchError, filter, switchMap, take, tap } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { LocalAuthService } from '../services/local-auth.service';
import { OidcAuthService } from '../services/oidc-auth.service';
import { AppConfigService } from '../services/app-config.service';
import { isSignInRequired, visitEndOf } from '../services/sandbox-fence';
import { SessionOverService } from '../services/session-over.service';
import { VisitEndService } from '../services/visit-end.service';
import { WEB_SESSION_PATH, isSessionEnded } from '../services/web-session.service';

// Module-level singletons: shared across all concurrent interceptor invocations
let isRenewing = false;
const tokenRenewed$ = new BehaviorSubject<string | null>(null);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const local = inject(LocalAuthService);
  const oidc = inject(OidcAuthService);
  const cfg = inject(AppConfigService);
  const visitEnd = inject(VisitEndService);
  const over = inject(SessionOverService);

  const token = auth.getToken();
  if (!token) {
    return next(withSessionCookie(req)).pipe(
      catchError((err: unknown) => {
        if (isRefused(err) && !asksWhoIsThere(req)) {
          if (isSessionEnded(err)) over.end();
          else if (auth.isUserAuthenticated()) void over.confirm();
        }
        return throwError(() => err);
      }),
    );
  }

  if (req.url.includes('/auth/refresh')) return next(withSessionCookie(req));

  return next(withBearer(req, token)).pipe(
    catchError((err: unknown) => {
      if (!isRefused(err)) return throwError(() => err);
      const ended = visitEndOf(err);
      if (ended) {
        visitEnd.end(ended);
        return throwError(() => err);
      }
      if (cfg.authMode === 'oidc') {
        if (!oidc.hasRefreshToken()) return throwError(() => err);
        return renewed(
          () => oidc.renewToken(),
          () => visitEnd.end('gone'),
          (fresh) => next(withBearer(req, fresh)),
        );
      }
      const startAgain = () => {
        local.forget();
        over.end();
      };
      if (!local.getRefreshToken()) {
        startAgain();
        return throwError(() => err);
      }
      return renewed(
        () => local.refresh(),
        startAgain,
        (fresh) => next(withBearer(req, fresh)),
      );
    }),
  );
};

function isRefused(err: unknown): err is HttpErrorResponse {
  return err instanceof HttpErrorResponse && err.status === 401 && !isSignInRequired(err);
}

/** Calls whose refusal is the answer itself, read by whoever made them. */
function asksWhoIsThere(req: HttpRequest<unknown>): boolean {
  return req.url.includes(WEB_SESSION_PATH) || req.url.endsWith('/api/v1/auth/me');
}

function withBearer(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

function withSessionCookie(req: HttpRequest<unknown>): HttpRequest<unknown> {
  return req.clone({ withCredentials: true });
}

/** One renewal at a time; calls refused meanwhile wait for it and go again. */
function renewed(
  renew: () => Observable<string>,
  refused: () => void,
  again: (token: string) => Observable<HttpEvent<unknown>>,
): Observable<HttpEvent<unknown>> {
  if (isRenewing) {
    return tokenRenewed$.pipe(
      filter((t): t is string => t !== null),
      take(1),
      switchMap(again),
    );
  }

  isRenewing = true;
  tokenRenewed$.next(null);

  return renew().pipe(
    tap((token) => {
      isRenewing = false;
      tokenRenewed$.next(token);
    }),
    catchError((renewErr) => {
      isRenewing = false;
      tokenRenewed$.next(null);
      const status = (renewErr as { status?: number } | null)?.status ?? 0;
      if (status >= 400 && status < 500) refused();
      return throwError(() => renewErr);
    }),
    switchMap(again),
  );
}
