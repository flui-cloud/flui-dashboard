import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../services/app-config.service';
import { FreshnessService } from '../services/freshness.service';
import { apiErrorMessageInterceptor } from './api-error-message.interceptor';
import { NOTHING_SENT, offlineInterceptor } from './offline.interceptor';

const API = 'https://api.example.com';

describe('offlineInterceptor', () => {
  let http: HttpClient;
  let wire: HttpTestingController;
  let online: boolean;
  const unreached = jasmine.createSpy('unreached');

  beforeEach(() => {
    online = true;
    unreached.calls.reset();
    spyOnProperty(navigator, 'onLine').and.callFake(() => online);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorMessageInterceptor, offlineInterceptor])),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: API } },
        { provide: FreshnessService, useValue: { unreached } },
      ],
    });
    http = TestBed.inject(HttpClient);
    wire = TestBed.inject(HttpTestingController);
  });
  afterEach(() => wire.verify());

  it('refuses a change without a network, and never sends it afterwards', () => {
    online = false;
    let said = '';
    http
      .post(`${API}/api/v1/applications/a/restart`, {})
      .subscribe({ error: (e) => (said = e.message) });
    expect(said).toBe(NOTHING_SENT);
    online = true;
    globalThis.dispatchEvent(new Event('online'));
    wire.expectNone(`${API}/api/v1/applications/a/restart`);
  });

  it('lets reading through, and tells when nobody answered', () => {
    http.get(`${API}/api/v1/applications`).subscribe({ error: () => undefined });
    wire.expectOne(`${API}/api/v1/applications`).error(new ProgressEvent('error'));
    expect(unreached).toHaveBeenCalledTimes(1);
  });

  it('takes a refusal for an answer', () => {
    http.get(`${API}/api/v1/applications`).subscribe({ error: () => undefined });
    wire
      .expectOne(`${API}/api/v1/applications`)
      .flush({}, { status: 500, statusText: 'Internal Server Error' });
    expect(unreached).not.toHaveBeenCalled();
  });
});
