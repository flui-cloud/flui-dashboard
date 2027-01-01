import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppConfigService } from '../../core/services/app-config.service';
import { OwnServerClusterService } from './own-server-cluster.service';

const API = 'http://api.test';
const BASE = `${API}/api/v1/infrastructure/clusters`;

describe('the own-server cluster client', () => {
  let service: OwnServerClusterService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: API } },
      ],
    });
    service = TestBed.inject(OwnServerClusterService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates the cluster on the server it names, buying nothing', async () => {
    const created = service.create(' edge ', ' 203.0.113.10 ', { source: 'provider' });
    const request = http.expectOne(BASE);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'edge',
      provider: 'byos',
      region: 'byos',
      nodeSize: 'byos',
      workerCount: 0,
      sharedStorageEnabled: false,
      metadata: { byos: { host: '203.0.113.10' } },
      nameServers: { source: 'provider' },
    });
    request.flush({ operation_id: 'op-1', cluster_id: 'c-1' });

    expect(await created).toEqual({ operationId: 'op-1', clusterId: 'c-1' });
  });

  it('asks for a new install command each time', async () => {
    const issued = service.installCommand('c-1');
    const request = http.expectOne(`${BASE}/c-1/byos-master/install-command`);
    expect(request.request.method).toBe('POST');
    request.flush({
      command: 'curl -fsSL https://api.example/x | sudo bash',
      expiresAt: '2026-12-12T10:00:00Z',
      host: '203.0.113.10',
      serverName: 'edge-master',
    });

    expect((await issued).serverName).toBe('edge-master');
  });
});
