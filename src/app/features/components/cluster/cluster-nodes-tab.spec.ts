import { signal } from '@angular/core';
import { ClusterStatus } from '../../model/cluster.models';
import { ClusterNodesTabComponent } from './cluster-nodes-tab.component';

describe('opening the nodes of a cluster', () => {
  const open = async (status: ClusterStatus) => {
    const loadClusterNodes = jasmine.createSpy('loadClusterNodes').and.resolveTo(undefined);
    const getStatus = jasmine.createSpy('getStatus').and.resolveTo(undefined);
    const tab = Object.assign(Object.create(ClusterNodesTabComponent.prototype), {
      cluster: signal({ id: 'c1', status }),
      isCreating: () => status === ClusterStatus.CREATING,
      clusterService: { loadClusterNodes },
      autoscaleService: { getStatus },
    }) as ClusterNodesTabComponent;
    tab.ngOnInit();
    await Promise.resolve();
    await Promise.resolve();
    return { loadClusterNodes, getStatus };
  };

  it('shows the servers that already exist while the cluster is being created', async () => {
    const { loadClusterNodes, getStatus } = await open(ClusterStatus.CREATING);
    expect(loadClusterNodes).toHaveBeenCalledOnceWith('c1');
    expect(getStatus).not.toHaveBeenCalled();
  });

  it('reads the scaling too once the cluster is ready', async () => {
    const { loadClusterNodes, getStatus } = await open(ClusterStatus.ACTIVE);
    expect(loadClusterNodes).toHaveBeenCalledOnceWith('c1');
    expect(getStatus).toHaveBeenCalledOnceWith('c1');
  });
});
