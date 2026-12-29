import { Routes } from '@angular/router';

const title = 'Workspaces - flui.cloud';
const form = () =>
  import('./features/components/workspaces/workspace-form.component').then(
    (m) => m.WorkspaceFormComponent,
  );
const job = () =>
  import('./features/components/workspaces/workspace-job-form.component').then(
    (m) => m.WorkspaceJobFormComponent,
  );

export const workspacesRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./features/components/workspaces/workspaces.component').then(
        (m) => m.WorkspacesComponent,
      ),
    title,
  },
  { path: 'new', loadComponent: form, title },
  {
    path: 'claude',
    loadComponent: () =>
      import('./features/components/workspaces/workspace-claude.component').then(
        (m) => m.WorkspaceClaudeComponent,
      ),
    title,
  },
  {
    path: 'everyone',
    loadComponent: () =>
      import('./features/components/workspaces/workspaces-everyone.component').then(
        (m) => m.WorkspacesEveryoneComponent,
      ),
    title,
  },
  {
    path: ':id',
    pathMatch: 'full',
    loadComponent: () =>
      import('./features/components/workspaces/workspace.component').then(
        (m) => m.WorkspaceComponent,
      ),
    title,
  },
  { path: ':id/settings', loadComponent: form, title },
  { path: ':id/jobs/new', loadComponent: job, title },
  { path: ':id/jobs/:jobId', loadComponent: job, title },
  {
    path: ':id/chats/:chatId',
    loadComponent: () =>
      import('./features/components/workspaces/chat/agent-chat.component').then(
        (m) => m.AgentChatComponent,
      ),
    data: { fill: true, width: 'full', app: true, tabs: false },
    title: 'Agent - flui.cloud',
  },
  {
    path: ':id/terminal',
    loadComponent: () =>
      import('./features/components/workspaces/workspace-terminal.component').then(
        (m) => m.WorkspaceTerminalComponent,
      ),
    data: { fill: true, width: 'full', app: true, tabs: false },
    title: 'Terminal - flui.cloud',
  },
];
