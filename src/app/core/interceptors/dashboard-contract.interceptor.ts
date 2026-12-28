import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AppConfigService } from '../services/app-config.service';
import { NewVersionService } from '../services/new-version.service';
import {
  DASHBOARD_CONTRACT,
  DASHBOARD_CONTRACT_HEADER,
  DASHBOARD_OUTDATED,
} from '../utils/dashboard-contract';
import { apiPath } from './sandbox-fence.interceptor';

export const dashboardContractInterceptor: HttpInterceptorFn = (req, next) => {
  if (
    ['GET', 'HEAD'].includes(req.method) ||
    apiPath(req.url, inject(AppConfigService).apiBaseUrl) === null
  ) {
    return next(req);
  }
  const injector = inject(Injector);
  return next(
    req.clone({ setHeaders: { [DASHBOARD_CONTRACT_HEADER]: `${DASHBOARD_CONTRACT}` } }),
  ).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.error?.code === DASHBOARD_OUTDATED) {
        injector.get(NewVersionService).refuse();
      }
      return throwError(() => error);
    }),
  );
};
