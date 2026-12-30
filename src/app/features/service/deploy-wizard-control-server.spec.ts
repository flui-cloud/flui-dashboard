import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApplicationsService } from '../../core/api/api/applications.service';
import { InfrastructureClustersService } from '../../core/api/api/infrastructureClusters.service';
import { NotificationService } from '../../core/services/notification.service';
import { ClusterType } from '../model/cluster.models';
import { AppUdpPortsService } from './app-udp-ports.service';
import { ApplicationService } from './application.service';
import { CatalogService } from './catalog.service';
import { DeployWizardStateService } from './deploy-wizard-state.service';
import { RepositoryService } from './repository.service';
import { TemplateService } from './template.service';

describe('the only server of the cluster is the one that runs Flui', () => {
  let state: DeployWizardStateService;
  let nodes: jasmine.Spy;
  let deploy: jasmine.Spy;

  const declare = (services?: { name: string; block: string }[]) =>
    state.initializeFromManifest(
      'r1',
      'acme/api',
      'main',
      {
        present: true,
        branch: 'main',
        valid: true,
        content: 'kind: Application',
        manifest: {
          kind: 'Application',
          apiVersion: 'flui.cloud/v1beta1',
          metadata: { name: 'api' },
          deploy: { port: 3000, services },
        },
      },
      'c1',
    );
  const postgres = [{ name: 'db', block: 'postgres-17' }];
  const asks = () => [state.allowMasterPlacementRelevant(), state.allowMasterPlacement()];
  const sent = () => deploy.calls.mostRecent().args[0];

  beforeEach(() => {
    nodes = jasmine.createSpy('nodes').and.returnValue(of([{ nodeType: 'master' }]));
    deploy = jasmine.createSpy('deploy').and.returnValue(of({ applicationId: 'a1' }));
    TestBed.configureTestingModule({
      providers: [
        DeployWizardStateService,
        {
          provide: ApplicationsService,
          useValue: { applicationsControllerDeployFromYaml: deploy },
        },
        {
          provide: InfrastructureClustersService,
          useValue: { clustersControllerGetClusterNodes: nodes },
        },
        { provide: NotificationService, useValue: { add: () => undefined } },
        { provide: CatalogService, useValue: { resetCapabilities: () => undefined } },
        { provide: ApplicationService, useValue: {} },
        { provide: RepositoryService, useValue: {} },
        { provide: TemplateService, useValue: {} },
        { provide: AppUdpPortsService, useValue: {} },
      ],
    });
    state = TestBed.inject(DeployWizardStateService);
  });

  it('asks for a flui.yaml that declares services, and sends the consent', async () => {
    declare(postgres);
    await state.refreshMasterPlacementRelevance('c1', ClusterType.CONTROL);
    expect(asks()).toEqual([true, true]);
    await state.orchestrateExistingRepoFlow();
    expect(sent().allowMasterPlacement).toBeTrue();
  });

  it('asks nothing without services, with another server, or on a workload cluster', async () => {
    declare();
    await state.refreshMasterPlacementRelevance('c1', ClusterType.CONTROL);
    expect(asks()).toEqual([false, false]);
    declare(postgres);
    await state.refreshMasterPlacementRelevance('c1', ClusterType.WORKLOAD);
    expect(asks()).toEqual([false, false]);
    expect(nodes).not.toHaveBeenCalled();
    nodes.and.returnValue(of([{ nodeType: 'master' }, { nodeType: 'worker' }]));
    await state.refreshMasterPlacementRelevance('c1', ClusterType.CONTROL);
    expect(asks()).toEqual([false, false]);
    await state.orchestrateExistingRepoFlow();
    expect('allowMasterPlacement' in sent()).toBeFalse();
  });

  it('asks after a refusal it did not see coming', async () => {
    declare(postgres);
    deploy.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { code: 'NO_WORKER_FOR_DEDICATED_APP', message: 'Allow it, or add a server.' },
          }),
      ),
    );
    expect(await state.orchestrateExistingRepoFlow()).toBeNull();
    expect(state.orchestrationError()).toBe('Allow it, or add a server.');
    expect(asks()).toEqual([true, false]);
  });
});
