import { TestBed } from '@angular/core/testing';
import { ApplicationsService } from '../../core/api/api/applications.service';
import { InfrastructureClustersService } from '../../core/api/api/infrastructureClusters.service';
import { NotificationService } from '../../core/services/notification.service';
import { AppUdpPortsService } from './app-udp-ports.service';
import { ApplicationService } from './application.service';
import { CatalogService } from './catalog.service';
import { DeployWizardStateService } from './deploy-wizard-state.service';
import { RepositoryService } from './repository.service';
import { TemplateService } from './template.service';

describe('the address proposed for an application of the catalog', () => {
  const proposed = async (capabilities: Record<string, boolean>) => {
    TestBed.configureTestingModule({
      providers: [
        DeployWizardStateService,
        { provide: ApplicationsService, useValue: {} },
        { provide: InfrastructureClustersService, useValue: {} },
        { provide: NotificationService, useValue: {} },
        { provide: ApplicationService, useValue: {} },
        { provide: RepositoryService, useValue: {} },
        { provide: TemplateService, useValue: {} },
        { provide: AppUdpPortsService, useValue: {} },
        {
          provide: CatalogService,
          useValue: { loadCapabilities: () => Promise.resolve(capabilities) },
        },
      ],
    });
    const state = TestBed.inject(DeployWizardStateService);
    await state.fetchClusterCapabilities('c1');
    return state.domainMode();
  };

  it('is a test one when the cluster has no zone', async () => {
    expect(await proposed({ hasDnsZone: false, canAutoAssignDomain: false })).toBe('auto');
  });

  it('is left for later when the zone cannot give a name with a certificate', async () => {
    expect(await proposed({ hasDnsZone: true, canAutoAssignDomain: false })).toBe('skip');
  });

  it('is a name of the zone when the cluster can assign it', async () => {
    expect(await proposed({ hasDnsZone: true, canAutoAssignDomain: true })).toBe('auto');
  });
});
