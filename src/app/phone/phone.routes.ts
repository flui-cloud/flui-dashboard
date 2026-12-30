import { inject } from '@angular/core';
import { CanMatchFn, Route, Routes } from '@angular/router';
import { LayoutService } from '../core/services/layout.service';
import { SandboxService } from '../core/services/sandbox.service';

const onPhone: CanMatchFn = () => inject(LayoutService).phone();
/** A guest sees one Workspace, and has pages of their own for it. */
const notGuest: CanMatchFn = () => !inject(SandboxService).guest();

const screen = (
  path: string,
  title: string,
  loadComponent: Route['loadComponent'],
  tabs = true,
  data: Route['data'] = {},
): Route => ({
  path,
  pathMatch: 'full',
  canMatch: [onPhone],
  loadComponent,
  title: `${title} - flui.cloud`,
  data: { app: true, tabs, ...data },
});

const LINES = { maskModeCaptureExempt: true };

const approvals = () => import('./screens/approvals.screen').then((m) => m.ApprovalsScreen);
const chat = () => import('./screens/chat.screen').then((m) => m.ChatScreen);

const problems = () => import('./screens/problems.screen').then((m) => m.ProblemsScreen);

const whole = (route: Route): Route => ({ ...route, canMatch: [onPhone, notGuest] });

/**
 * The screens made for a phone, under the same addresses as the pages they
 * stand for. Every other address opens the dashboard's page inside the app.
 */
export const phoneRoutes: Routes = [
  screen('assistant', 'Chat', chat),
  whole(
    screen('monitor', 'Monitor', () =>
      import('./screens/monitor.screen').then((m) => m.MonitorScreen),
    ),
  ),

  whole(
    screen(
      'monitor/servers/:cluster/:name',
      'Server',
      () => import('./screens/server.screen').then((m) => m.ServerScreen),
      false,
    ),
  ),

  whole(screen('monitor/servers/:cluster/:name/problems', 'Problems', problems, false)),

  whole(
    screen('apps/applications', 'Apps', () =>
      import('./screens/apps.screen').then((m) => m.AppsScreen),
    ),
  ),

  whole(
    screen(
      'apps/applications/:id',
      'App',
      () => import('./screens/app.screen').then((m) => m.AppScreen),
      false,
    ),
  ),

  whole(screen('apps/applications/:id/problems', 'Problems', problems, false)),

  whole(
    screen(
      'apps/applications/:id/copies',
      'Copies',
      () => import('./screens/copies.screen').then((m) => m.CopiesScreen),
      false,
    ),
  ),

  whole(
    screen(
      'apps/applications/:id/logs',
      'Logs',
      () => import('./screens/logs.screen').then((m) => m.LogsScreen),
      false,
      LINES,
    ),
  ),
  screen(
    'logs',
    'Logs',
    () => import('./screens/logs.screen').then((m) => m.LogsScreen),
    false,
    LINES,
  ),
  whole(
    screen(
      'logs/sign-ins/:cluster/:server',
      'Sign-ins',
      () => import('./screens/sign-ins.screen').then((m) => m.SignInsScreen),
      false,
    ),
  ),
  screen('workspaces', 'Workspaces', () =>
    import('./screens/agents.screen').then((m) => m.AgentsScreen),
  ),
  screen(
    'workspaces/task',
    'New task',
    () => import('./screens/task.screen').then((m) => m.TaskScreen),
    false,
  ),
  screen('inbox', 'Inbox', approvals),
  screen('inbox/waiting', 'Inbox', approvals),
  screen('agents/requests', 'Inbox', approvals),
  screen('agents/requests/:proposalId', 'Inbox', approvals),
  screen(
    'account',
    'Account',
    () => import('./screens/account.screen').then((m) => m.AccountScreen),
    false,
  ),
  screen(
    'account/notifications',
    'Notifications',
    () => import('./screens/notifications.screen').then((m) => m.NotificationsScreen),
    false,
  ),
  screen('more', 'All', () => import('./screens/pages.screen').then((m) => m.PagesScreen)),
  {
    path: 'account/details',
    canMatch: [onPhone],
    loadComponent: () =>
      import('../features/components/account/account.component').then((m) => m.AccountComponent),
    title: 'Account - flui.cloud',
  },
  // The same addresses on a wide screen, for whoever opens one there or asks for the full dashboard.
  { path: 'monitor', pathMatch: 'full', redirectTo: '/dashboard' },
  { path: 'monitor/servers/:cluster/:name/problems', redirectTo: '/cluster/:cluster/problems' },
  { path: 'monitor/servers/:cluster/:name', redirectTo: '/cluster/:cluster' },
  { path: 'apps/applications/:id/copies', redirectTo: '/apps/applications/:id/resources' },
  { path: 'apps/applications/:id/diagnoses', redirectTo: '/apps/applications/:id/problems' },
  { path: 'more', redirectTo: '/dashboard' },
  { path: 'workspaces/task', redirectTo: '/workspaces' },
  { path: 'account/details', redirectTo: '/account' },
];
