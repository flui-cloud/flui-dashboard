import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AppConfigService } from '../services/app-config.service';
import { FreshnessService } from '../services/freshness.service';
import { apiPath } from './sandbox-fence.interceptor';

export const NOTHING_SENT = 'You are offline. Nothing was sent.';

/** Without a network a change is refused at once, and never kept to be sent later. */
export const offlineInterceptor: HttpInterceptorFn = (req, next) => {
  if (apiPath(req.url, inject(AppConfigService).apiBaseUrl) === null) return next(req);
  if (navigator.onLine === false && !['GET', 'HEAD'].includes(req.method)) {
    return throwError(
      () =>
        new HttpErrorResponse({
          status: 0,
          statusText: 'Offline',
          url: req.url,
          error: { message: NOTHING_SENT },
        }),
    );
  }
  const injector = inject(Injector);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 0) {
        injector.get(FreshnessService).unreached();
      }
      return throwError(() => error);
    }),
  );
};
