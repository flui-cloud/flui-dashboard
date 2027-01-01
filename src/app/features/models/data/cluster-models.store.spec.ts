import { signal } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ClusterService } from '../../service/cluster.service';
import { cluster } from '../testing/models-fixture';
import { ClusterModelsStore } from './cluster-models.store';
import { ClusterModels, ModelsService } from './models.service';

describe('the models of a cluster, while they are being prepared', () => {
  const active = (id: string) => ({ id, name: id, status: 'active', clusterType: 'workload' });
  let clusters: ReturnType<typeof signal<ReturnType<typeof active>[]>>;
  let answers: ((models: ClusterModels) => void)[];
  let api: jasmine.SpyObj<ModelsService>;
  let store: ClusterModelsStore;

  beforeEach(() => {
    localStorage.removeItem('flui:models-cluster');
    clusters = signal([active('c1'), active('c2')]);
    answers = [];
    api = jasmine.createSpyObj('ModelsService', ['onCluster', 'removeGateway']);
    api.onCluster.and.callFake(() => new Promise((resolve) => answers.push(resolve)));
    api.removeGateway.and.resolveTo();
    TestBed.configureTestingModule({
      providers: [
        ClusterModelsStore,
        { provide: ModelsService, useValue: api },
        { provide: ClusterService, useValue: { clusters, loadClusters: async () => undefined } },
      ],
    });
  });
  afterEach(() => TestBed.resetTestingModule());

  it('waits for a slow answer before asking again, and takes it', fakeAsync(() => {
    store = TestBed.inject(ClusterModelsStore);
    void store.open();
    tick();
    answers[0](cluster({ gateway: 'starting' }));
    tick(5_000);
    expect(api.onCluster).toHaveBeenCalledTimes(2);
    tick(15_000);
    expect(api.onCluster).toHaveBeenCalledTimes(2);
    answers[1](cluster({ gateway: 'running' }));
    tick();
    expect(store.models()?.gateway).toBe('running');
    tick(10_000);
    expect(api.onCluster).toHaveBeenCalledTimes(2);
    TestBed.resetTestingModule();
  }));

  it('removes the gateway of the cluster on screen, whatever the list became', fakeAsync(() => {
    store = TestBed.inject(ClusterModelsStore);
    void store.open();
    tick();
    answers[0](cluster({ applications: [] }));
    tick();
    clusters.set([active('c2')]);
    void store.removeGateway();
    tick();
    expect(api.removeGateway).toHaveBeenCalledOnceWith('c1');
    TestBed.resetTestingModule();
  }));
});
