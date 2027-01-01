import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SandboxService } from '../../../core/services/sandbox.service';
import { AppEndpointsService } from '../../service/app-endpoints.service';
import { BackupService } from '../../service/backup.service';
import { ClusterAutoscaleService } from '../../service/cluster-autoscale.service';
import { ClusterDnsZoneService } from '../../service/cluster-dns-zone.service';
import { ClusterMonitoringService } from '../../service/cluster-monitoring.service';
import { ClusterVariablesService } from '../../service/cluster-variables.service';
import { ClusterService } from '../../service/cluster.service';
import { FirewallV2Service } from '../../service/firewall-v2.service';
import { PlatformComponentsService } from '../../service/platform-components.service';
import { ProvidersService } from '../../service/providers.service';
import { ClusterOverviewTabComponent } from './cluster-overview-tab.component';

function overview(getClusterProtection: () => Promise<unknown>) {
  const backups = { loadPoliciesByCluster: async () => [], getClusterProtection };
  const unused = [
    AppEndpointsService,
    ClusterAutoscaleService,
    ClusterDnsZoneService,
    ClusterVariablesService,
    FirewallV2Service,
    PlatformComponentsService,
    ProvidersService,
    SandboxService,
  ];
  TestBed.configureTestingModule({
    providers: [
      ...unused.map((provide) => ({ provide, useValue: {} })),
      { provide: ClusterService, useValue: { cluster: signal({ id: 'c1' }) } },
      { provide: BackupService, useValue: backups },
      { provide: ClusterMonitoringService, useValue: { stopPolling: () => undefined } },
    ],
  });
  TestBed.overrideComponent(ClusterOverviewTabComponent, { set: { template: '', imports: [] } });
  return TestBed.createComponent(ClusterOverviewTabComponent).componentInstance;
}

describe('cluster overview — backups with no application yet', () => {
  it('knows they are on even with no policy to show', async () => {
    const tab = overview(async () => ({ protected: true }));
    await tab.refreshClusterPolicies();
    expect(tab.clusterPolicies()).toEqual([]);
    expect(tab.backupsOn()).toBeTrue();
  });

  it('keeps offering to enable them when that cannot be read', async () => {
    const tab = overview(() => Promise.reject(new Error('offline')));
    await tab.refreshClusterPolicies();
    expect(tab.backupsOn()).toBeFalse();
  });
});
