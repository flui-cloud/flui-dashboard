import { Routes } from '@angular/router';

const title = 'Operators - flui.cloud';
const form = () =>
  import('./features/components/operators/operator-form.component').then(
    (m) => m.OperatorFormComponent,
  );

export const operatorsRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./features/components/operators/operators.component').then(
        (m) => m.OperatorsComponent,
      ),
    title,
  },
  { path: 'new', loadComponent: form, title },
  {
    path: 'runs/:id',
    loadComponent: () =>
      import('./features/components/operators/operator-run.component').then(
        (m) => m.OperatorRunComponent,
      ),
    title,
  },
  {
    path: ':id/look',
    loadComponent: () =>
      import('./features/components/operators/operator-look.component').then(
        (m) => m.OperatorLookComponent,
      ),
    title,
  },
  { path: ':id', loadComponent: form, title },
];
