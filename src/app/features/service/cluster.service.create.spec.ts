import { TestBed } from '@angular/core/testing';
import { NEVER, of } from 'rxjs';
import { InfrastructureClustersService } from '../../core/api/api/infrastructureClusters.service';
import { InfrastructureOperationsService } from '../../core/api/api/infrastructureOperations.service';
import { ProviderManagementService } from '../../core/api/api/providerManagement.service';
import { VirtualInstancesService } from '../../core/api/api/virtualInstances.service';
import { SandboxService } from '../../core/services/sandbox.service';
import { ToastService } from '../../shared/services/toast.service';
import { ClusterConfiguration } from '../model/cluster.models';
import { ClusterService } from './cluster.service';
import { InfrastructureWebSocketService } from './infrastructure-websocket.service';
import { InstallLogService } from './install-log.service';
import { ProvidersService } from './providers.service';

describe('the request that creates a cluster', () => {
  async function sent(asked: Partial<ClusterConfiguration>) {
    const create = jasmine
      .createSpy()
      .and.returnValue(of({ operation_id: 'op', cluster_id: 'one' }));
    const nothing = [
      ProviderManagementService,
      VirtualInstancesService,
      SandboxService,
      ToastService,
      InstallLogService,
      ProvidersService,
    ].map((provide) => ({ provide, useValue: {} }));
    TestBed.configureTestingModule({
      providers: [
        ...nothing,
        {
          provide: InfrastructureOperationsService,
          useValue: { infrastructureOperationsControllerGetOperationStatus: () => NEVER },
        },
        {
          provide: InfrastructureClustersService,
          useValue: { clustersControllerCreateCluster: create },
        },
        {
          provide: InfrastructureWebSocketService,
          useValue: { subscribeToOperation: () => undefined },
        },
      ],
    });
    await TestBed.inject(ClusterService).createCluster({
      name: 'edge',
      provider: 'vultr',
      region: 'fra',
      nodeTypeId: 'small',
      minNodes: 1,
      maxNodes: 1,
      sshKeys: [],
      ...asked,
    } as ClusterConfiguration);
    return create.calls.mostRecent().args[0];
  }

  it('asks for every node that was chosen, the master among them', async () => {
    expect(await sent({ minNodes: 3, maxNodes: 3 })).toEqual(
      jasmine.objectContaining({ workerCount: 2, minNodes: 3, maxNodes: 3 }),
    );
  });

  it('asks for the master alone when one node was chosen', async () => {
    expect((await sent({})).workerCount).toBe(0);
  });

  it('leaves the servers of a cluster in three locations to its own plan', async () => {
    const body = await sent({
      minNodes: 3,
      maxNodes: 3,
      highAvailability: { shapes: {}, completeLater: false } as never,
    });
    expect(body.workerCount).toBe(0);
    expect(body.minNodes).toBeUndefined();
  });
});
