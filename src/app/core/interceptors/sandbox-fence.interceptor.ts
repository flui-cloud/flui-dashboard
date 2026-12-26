import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { AppConfigService } from '../services/app-config.service';
import { SandboxService } from '../services/sandbox.service';
import { ToastService } from '../../shared/services/toast.service';
import { InstallPromptService } from '../services/install-prompt.service';
import {
  SANDBOX_NOT_IN_TRIAL,
  SANDBOX_ROUTE_FORBIDDEN,
  SANDBOX_SIGN_IN_REQUIRED,
  isSignInRequired,
} from '../services/sandbox-fence';

const SIGN_IN_NOTICE_GAP_MS = 5000;
let lastSignInNoticeAt = 0;

/** Answered to anybody, and asked before it is known who is asking. */
const ASKED_BY_ANYONE = new Set(['/auth/config', '/sandbox/visitor/admission']);

/**
 * A guest never sends what the API's fence would refuse: the call is answered
 * here with the same 403 the API gives, so no screen waits on it and the
 * instance is not asked dozens of times a page for something it will say no to.
 */
export const sandboxFenceInterceptor: HttpInterceptorFn = (req, next) => {
  const path = apiPath(req.url, inject(AppConfigService).apiBaseUrl);
  if (path === null || ASKED_BY_ANYONE.has(path.split('?')[0])) return next(req);
  const sandbox = inject(SandboxService);
  const toast = inject(ToastService);
  const gate = inject(InstallPromptService);
  if (sandbox.allows(req.method, path)) {
    if (sandbox.needsSignIn(req.method, path)) {
      noticeSignIn(toast, gate);
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 401,
            statusText: 'Unauthorized',
            url: req.url,
            error: { statusCode: 401, code: SANDBOX_SIGN_IN_REQUIRED },
          }),
      );
    }
    return next(req).pipe(
      catchError((error: unknown) => {
        if (isSignInRequired(error)) noticeSignIn(toast, gate);
        return throwError(() => error);
      }),
    );
  }
  return throwError(
    () =>
      new HttpErrorResponse({
        status: 403,
        statusText: 'Forbidden',
        url: req.url,
        error: { statusCode: 403, code: SANDBOX_ROUTE_FORBIDDEN, message: SANDBOX_NOT_IN_TRIAL },
      }),
  );
};

function noticeSignIn(toast: ToastService, gate: InstallPromptService): void {
  const now = Date.now();
  if (now - lastSignInNoticeAt < SIGN_IN_NOTICE_GAP_MS) return;
  lastSignInNoticeAt = now;
  toast.showInfo({
    title: 'This demo is read-only',
    message: 'Install Flui on your own server to do this.',
    action: { label: 'Install Flui', onClick: () => gate.visitInstallPage() },
  });
}

export function apiPath(url: string, apiBaseUrl = ''): string | null {
  let base = apiBaseUrl;
  while (base.endsWith('/')) base = base.slice(0, -1);
  const prefix = `${base}/api/v1/`;
  if (!base || !url.startsWith(prefix)) return null;
  return `/${url.slice(prefix.length)}`;
}
