import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../services/app-config.service';
import { NewVersionService } from '../services/new-version.service';
import { DASHBOARD_CONTRACT } from '../utils/dashboard-contract';
import { dashboardContractInterceptor } from './dashboard-contract.interceptor';

const API = 'https://api.example.com';

describe('dashboardContractInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([dashboardContractInterceptor])),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: API } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('names its contract on changes to Flui, and nowhere else', () => {
    const sent = (method: string, url: string) => {
      http.request(method, url).subscribe();
      const { request } = backend.expectOne(url);
      return request.headers.get('X-Flui-Dashboard');
    };
    expect(sent('POST', `${API}/api/v1/apps`)).toBe(`${DASHBOARD_CONTRACT}`);
    expect(sent('GET', `${API}/api/v1/apps`)).toBeNull();
    expect(sent('POST', 'https://elsewhere.test/x')).toBeNull();
  });

  it('asks for a reload when Flui no longer takes its changes', () => {
    let status = 0;
    http.delete(`${API}/api/v1/apps/1`).subscribe({ error: (e) => (status = e.status) });
    backend
      .expectOne(`${API}/api/v1/apps/1`)
      .flush({ code: 'DASHBOARD_OUTDATED' }, { status: 409, statusText: 'Conflict' });
    expect(status).toBe(409);
    expect(TestBed.inject(NewVersionService).refused()).toBeTrue();
  });

  it('does not take any other conflict for that', () => {
    http.delete(`${API}/api/v1/apps/1`).subscribe({ error: () => undefined });
    backend
      .expectOne(`${API}/api/v1/apps/1`)
      .flush({ code: 'OTHER' }, { status: 409, statusText: 'Conflict' });
    expect(TestBed.inject(NewVersionService).refused()).toBeFalse();
  });
});
