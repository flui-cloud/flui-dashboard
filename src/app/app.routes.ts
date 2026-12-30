import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { LayoutService } from './core/services/layout.service';
import { authGuard } from './core/guards/auth.guard';
import { databaseConsoleRoutes } from './database-console.routes';
import { infrastructureRoutes } from './infrastructure.routes';
import { appsRoutes } from './apps.routes';
import { managementRoutes } from './management.routes';
import { clusterRoutes } from './cluster.routes';
import { scalingRoutes } from './scaling.routes';
import { environment } from '../environments/environment';
import { agentsRoutes } from './agents.routes';
import { inboxRoutes } from './inbox.routes';
import { operatorsRoutes } from './operators.routes';
import { workspacesRoutes } from './workspaces.routes';
import { phoneRoutes } from './phone/phone.routes';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/components/auth/login/login.component').then((m) => m.LoginComponent),
    title: 'Login - flui.cloud',
  },
  {
    path: 'auth/callback',
    loadComponent: () =>
      import('./features/components/auth/callback/callback.component').then(
        (m) => m.CallbackComponent,
      ),
    title: 'Auth - flui.cloud',
  },
  {
    path: 'get-app',
    loadComponent: () => import('./phone/screens/get-app.screen').then((m) => m.GetAppScreen),
    title: 'Flui on your phone - flui.cloud',
  },
  {
    path: 'gateway-login',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/components/auth/gateway-login.component').then(
        (m) => m.GatewayLoginComponent,
      ),
    title: 'Sign in - flui.cloud',
  },
  {
    path: 'try',
    pathMatch: 'full',
    loadComponent: () =>
      import('./features/components/auth/try/try.component').then((m) => m.TryComponent),
    title: 'Demo - flui.cloud',
  },
  // Fixtures, for the visual bench. Left out of a production build entirely:
  // the route sits outside the authenticated shell, so shipping it would put
  // invented cluster data on an open page.
  ...(environment.production
    ? []
    : [
        {
          path: 'kit',
          loadComponent: () => import('./ui/kit-page/kit-page').then((m) => m.KitPage),
          title: 'Kit - flui.cloud',
        },
        {
          path: 'kit/resource',
          redirectTo: 'kit/resource/overview',
          pathMatch: 'full' as const,
        },
        {
          path: 'kit/resource/:section',
          loadComponent: () => import('./ui/kit-page/kit-resource').then((m) => m.KitResource),
          title: 'Resource prototype - flui.cloud',
        },
        {
          path: 'mock/scaling-section',
          loadChildren: () =>
            import('./scaling-fixture.routes').then((m) => m.scalingFixtureRoutes),
          title: 'Scaling section — fixture',
        },
      ]),
  {
    path: 'repositories',
    redirectTo: '/apps/repositories',
    pathMatch: 'prefix',
  },
  {
    path: 'github/installed',
    loadComponent: () =>
      import('./features/components/application/github-installed.component').then(
        (m) => m.GithubInstalledComponent,
      ),
    title: 'GitHub — flui.cloud',
  },

  {
    path: '',
    loadComponent: () =>
      import('./layout/components/shell/shell-layout.component').then(
        (m) => m.ShellLayoutComponent,
      ),
    canActivate: [authGuard],
    children: [
      {
        path: '',
        redirectTo: () => (inject(LayoutService).phone() ? 'assistant' : 'dashboard'),
        pathMatch: 'full',
      },
      ...phoneRoutes,
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/components/dashboard/dashboard.component').then(
            (m) => m.DashboardComponent,
          ),
        title: 'Dashboard - flui.cloud',
      },
      {
        path: 'logs',
        loadChildren: () => import('./logs.routes').then((m) => m.logsRoutes),
      },
      {
        path: 'space',
        loadComponent: () =>
          import('./features/components/space/guest-space.component').then(
            (m) => m.GuestSpaceComponent,
          ),
        title: 'Your space - flui.cloud',
      },
      {
        path: 'space/live',
        loadComponent: () =>
          import('./features/components/space/guest-live.component').then(
            (m) => m.GuestLiveComponent,
          ),
        title: 'Live - flui.cloud',
      },
      {
        path: 'space/domains',
        loadComponent: () =>
          import('./features/components/space/guest-domains.component').then(
            (m) => m.GuestDomainsComponent,
          ),
        title: 'Domains - flui.cloud',
      },
      {
        path: 'space/backups',
        loadComponent: () =>
          import('./features/components/space/guest-backups.component').then(
            (m) => m.GuestBackupsComponent,
          ),
        title: 'Backups - flui.cloud',
      },
      {
        path: 'space/security',
        loadComponent: () =>
          import('./features/components/space/guest-security.component').then(
            (m) => m.GuestSecurityComponent,
          ),
        title: 'Security - flui.cloud',
      },
      {
        path: 'space/costs',
        loadComponent: () =>
          import('./features/components/space/guest-costs.component').then(
            (m) => m.GuestCostsComponent,
          ),
        title: 'What it would cost you - flui.cloud',
      },
      {
        path: 'space/export',
        loadComponent: () =>
          import('./features/components/space/guest-export.component').then(
            (m) => m.GuestExportComponent,
          ),
        title: 'Export - flui.cloud',
      },
      {
        path: 'topology',
        loadComponent: () =>
          import('./features/components/topology/topology-page.component').then(
            (m) => m.TopologyPageComponent,
          ),
        data: { width: 'full' },
        title: 'Topology - flui.cloud',
      },

      ...databaseConsoleRoutes,

      {
        path: 'infrastructure',
        children: infrastructureRoutes,
      },
      {
        path: 'apps',
        children: appsRoutes,
      },
      {
        path: 'management',
        children: managementRoutes,
      },
      {
        path: 'cluster',
        children: clusterRoutes,
      },
      {
        path: 'scaling',
        children: scalingRoutes,
      },

      {
        path: 'inbox',
        children: inboxRoutes,
      },
      {
        path: 'assistant',
        loadComponent: () =>
          import('./features/components/assistant/assistant-page.component').then(
            (m) => m.AssistantPageComponent,
          ),
        data: { fill: true },
        title: 'Assistant - flui.cloud',
      },
      {
        path: 'agents',
        children: agentsRoutes,
      },
      {
        path: 'operators',
        children: operatorsRoutes,
      },
      {
        path: 'workspaces',
        children: workspacesRoutes,
      },
      {
        path: 'account',
        loadComponent: () =>
          import('./features/components/account/account.component').then((m) => m.AccountComponent),
        title: 'Account - flui.cloud',
      },
      {
        path: 'account/notifications',
        loadComponent: () =>
          import('./features/components/account/notifications.component').then(
            (m) => m.NotificationsComponent,
          ),
        title: 'Notifications - flui.cloud',
      },
      // Where the emails sent before 0.17.0-rc.15 point.
      { path: 'account/emails', redirectTo: 'account/notifications' },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/components/settings/settings.component').then(
            (m) => m.SettingsComponent,
          ),
        title: 'Settings - flui.cloud',
      },
      {
        path: 'chart-demo',
        loadComponent: () =>
          import('./shared/components/charts/chart-demo/chart-demo.component').then(
            (m) => m.ChartDemoComponent,
          ),
        title: 'Chart Demo - flui.cloud',
      },
    ],
  },

  {
    path: '**',
    redirectTo: '/dashboard',
  },
];
