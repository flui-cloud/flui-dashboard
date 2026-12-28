import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { AppConfigService } from '../services/app-config.service';
import { VisitEndService } from '../services/visit-end.service';

export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(AuthService).isUserAuthenticated()) return true;

  // Preserve the attempted URL so the user lands back here after login.
  const door = inject(AppConfigService).simulation ? '/try' : '/login';
  return (
    inject(VisitEndService).landing() ??
    inject(Router).createUrlTree([door], { queryParams: { redirect: state.url } })
  );
};
