import { Routes } from '@angular/router';

export const logsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/components/logs/logs-page.component').then((m) => m.LogsPageComponent),
    title: 'Logs - flui.cloud',
    data: { maskModeCaptureExempt: true },
  },
  {
    path: 'sign-ins/:cluster/:server',
    loadComponent: () =>
      import('./features/components/logs/sign-ins.component').then((m) => m.SignInsComponent),
    title: 'Sign-ins - flui.cloud',
  },
];
