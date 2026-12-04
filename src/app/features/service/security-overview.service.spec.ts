import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppConfigService } from '../../core/services/app-config.service';
import { securityOverview } from '../components/security/security-fixtures';
import { SecurityOverviewService } from './security-overview.service';

const API = 'http://api.test';

describe('the security overview client', () => {
  let service: SecurityOverviewService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: API } },
      ],
    });
    service = TestBed.inject(SecurityOverviewService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the overview', async () => {
    const done = service.load();
    const req = http.expectOne(`${API}/api/v1/security/overview`);
    expect(req.request.method).toBe('GET');
    req.flush(securityOverview());
    await done;
    expect(service.overview()?.release).toBe('0.16.0-rc.5');
  });

  it('checks now by asking the API to re-read the vulnerability file', async () => {
    const done = service.check();
    const req = http.expectOne(`${API}/api/v1/security/overview/check`);
    expect(req.request.method).toBe('POST');
    req.flush(securityOverview({ checkedAt: '2026-12-03T21:00:00.000Z' }));
    await done;
    expect(service.overview()?.checkedAt).toBe('2026-12-03T21:00:00.000Z');
    expect(service.loading()).toBeFalse();
  });
});
