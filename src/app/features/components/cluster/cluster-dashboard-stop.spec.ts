import { signal } from '@angular/core';
import { ClusterService } from '../../service/cluster.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { ClusterDashboardComponent } from './cluster-dashboard.component';

describe('stopping a cluster', () => {
  const press = async (answer: boolean) => {
    const stopCluster = jasmine.createSpy('stopCluster').and.resolveTo(undefined);
    const confirm = jasmine.createSpy('confirm').and.resolveTo(answer);
    const page = Object.assign(Object.create(ClusterDashboardComponent.prototype), {
      cluster: signal({ id: 'c1', name: 'shop' }),
      powerAlert: signal(null),
      clusterService: { stopCluster } as unknown as ClusterService,
      confirm: { confirm } as unknown as ConfirmService,
    }) as ClusterDashboardComponent;
    await page.stopCluster();
    return { stopCluster, asked: confirm.calls.mostRecent().args[0] };
  };

  it('asks first, naming the cluster and what stops', async () => {
    const { stopCluster, asked } = await press(true);
    expect(asked.title).toBe('Stop shop?');
    expect(asked.body).toContain('stops answering');
    expect(stopCluster).toHaveBeenCalledOnceWith('c1');
  });

  it('leaves it running when the person says no', async () => {
    expect((await press(false)).stopCluster).not.toHaveBeenCalled();
  });
});
