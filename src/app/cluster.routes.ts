import { Routes } from '@angular/router';

export const clusterRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/components/cluster/cluster-list.component').then(
        (m) => m.ClusterListComponent,
      ),
    title: 'Clusters - flui.cloud',
  },
  {
    path: 'overview',
    redirectTo: '',
    pathMatch: 'full',
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./features/components/cluster/cluster-creation-wizard.component').then(
        (m) => m.ClusterCreationWizardComponent,
      ),
    title: 'Create Cluster - flui.cloud',
  },
  {
    path: 'new/own-server',
    loadComponent: () =>
      import('./features/components/cluster/cluster-create-own-server.component').then(
        (m) => m.ClusterCreateOwnServerComponent,
      ),
    title: 'Create Cluster on Your Server - flui.cloud',
  },
  {
    path: 'create/:operationId',
    loadComponent: () =>
      import('./features/components/cluster/cluster-progress-tracker.component').then(
        (m) => m.ClusterProgressTrackerComponent,
      ),
    title: 'Creating Cluster - flui.cloud',
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./features/components/cluster/cluster-dashboard.component').then(
        (m) => m.ClusterDashboardComponent,
      ),
    title: 'Cluster Details - flui.cloud',
    data: { focus: true },
    children: [
      { path: '', redirectTo: 'overview', pathMatch: 'full' },
      {
        path: 'overview',
        loadComponent: () =>
          import('./features/components/cluster/cluster-overview-tab.component').then(
            (m) => m.ClusterOverviewTabComponent,
          ),
      },
      {
        path: 'monitoring',
        loadComponent: () =>
          import('./features/components/cluster/cluster-monitoring-tab.component').then(
            (m) => m.ClusterMonitoringTabComponent,
          ),
      },
      {
        path: 'logs',
        data: { maskModeCaptureExempt: true },
        loadComponent: () =>
          import('./features/components/logs/cluster-logs-tab.component').then(
            (m) => m.ClusterLogsTabComponent,
          ),
      },
      {
        path: 'problems',
        data: { problemsOf: 'cluster' },
        loadComponent: () =>
          import('./features/components/problems/problems-tab.component').then(
            (m) => m.ProblemsTabComponent,
          ),
      },
      {
        path: 'network',
        loadComponent: () =>
          import('./features/components/cluster/cluster-network-tab.component').then(
            (m) => m.ClusterNetworkTabComponent,
          ),
      },
      {
        path: 'storage',
        loadComponent: () =>
          import('./features/components/cluster/cluster-storage-tab.component').then(
            (m) => m.ClusterStorageTabComponent,
          ),
      },
      {
        path: 'leftovers',
        loadComponent: () =>
          import('./features/components/cluster/cluster-leftovers-tab.component').then(
            (m) => m.ClusterLeftoversTabComponent,
          ),
      },
      {
        path: 'availability',
        loadComponent: () =>
          import('./features/components/cluster/cluster-ha-tab.component').then(
            (m) => m.ClusterHaTabComponent,
          ),
      },
      {
        path: 'nodes',
        loadComponent: () =>
          import('./features/components/cluster/cluster-nodes-tab.component').then(
            (m) => m.ClusterNodesTabComponent,
          ),
      },
      {
        // Autoscaling and Scaling steered the same node count from two places.
        // The section that can actually act kept the job; this keeps old links alive.
        path: 'autoscaling',
        redirectTo: 'scaling',
        pathMatch: 'full',
      },
      {
        path: 'scaling',
        loadComponent: () =>
          import('./features/components/cluster/cluster-scaling-tab.component').then(
            (m) => m.ClusterScalingTabComponent,
          ),
      },
      {
        path: 'firewall',
        loadComponent: () =>
          import('./features/components/cluster/cluster-firewall-tab.component').then(
            (m) => m.ClusterFirewallTabComponent,
          ),
      },
      {
        path: 'dns',
        loadComponent: () =>
          import('./features/components/cluster/cluster-dns-tab.component').then(
            (m) => m.ClusterDnsTabComponent,
          ),
      },
      {
        path: 'variables',
        loadComponent: () =>
          import('./features/components/cluster/cluster-variables-tab.component').then(
            (m) => m.ClusterVariablesTabComponent,
          ),
      },
      {
        path: 'pricing',
        loadComponent: () =>
          import('./features/components/cluster/cluster-pricing-tab.component').then(
            (m) => m.ClusterPricingTabComponent,
          ),
      },
      {
        path: 'security',
        loadComponent: () =>
          import('./features/components/cluster/cluster-security-tab.component').then(
            (m) => m.ClusterSecurityTabComponent,
          ),
      },
    ],
  },
];
