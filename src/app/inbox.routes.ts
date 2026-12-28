import { Routes } from '@angular/router';

const page = () =>
  import('./features/components/inbox/inbox.component').then((m) => m.InboxComponent);
const title = 'Inbox - flui.cloud';

export const inboxRoutes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: page, title, data: { view: 'inbox' } },
  {
    path: 'open/:id',
    loadComponent: () =>
      import('./features/components/inbox/inbox-open.component').then((m) => m.InboxOpenComponent),
    title,
  },
  { path: 'waiting', loadComponent: page, title, data: { view: 'waiting' } },
  { path: 'archived', loadComponent: page, title, data: { view: 'archived' } },
];
