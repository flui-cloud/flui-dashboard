import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppConfigService } from './app-config.service';

const STALE = {
  apiBaseUrl: 'https://api.203-0-113-7.nip.io',
  wsUrl: 'wss://api.203-0-113-7.nip.io',
  authMode: 'oidc',
  oidcIssuer: 'https://auth.203-0-113-7.nip.io',
  oidcClientId: '',
  certificateMode: 'production',
};

describe('AppConfigService', () => {
  let service: AppConfigService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AppConfigService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function load(raw: object, api?: object | 'down'): void {
    let done = false;
    service.load().subscribe(() => (done = true));
    httpMock.expectOne('/assets/config.json').flush(raw);
    if (api !== undefined) {
      const req = httpMock.expectOne(`${STALE.apiBaseUrl}/api/v1/auth/config`);
      if (api === 'down') {
        req.error(new ProgressEvent('error'));
      } else {
        req.flush(api);
      }
    }
    expect(done).toBeTrue();
  }

  it('signs in against the issuer and client the API accepts, over a config.json left behind by a domain move', () => {
    load(STALE, {
      authMode: 'oidc',
      issuer: 'https://auth.example.com',
      clientId: '388310378548887581',
    });
    expect(service.oidcIssuer).toBe('https://auth.example.com');
    expect(service.oidcClientId).toBe('388310378548887581');
  });

  it('keeps config.json when the API cannot be reached', () => {
    load({ ...STALE, oidcClientId: 'from-config' }, 'down');
    expect(service.oidcIssuer).toBe(STALE.oidcIssuer);
    expect(service.oidcClientId).toBe('from-config');
  });

  it('waits for the network instead of starting with the defaults', fakeAsync(() => {
    let done = false;
    service.load().subscribe(() => (done = true));
    httpMock.expectOne('/assets/config.json').error(new ProgressEvent('error'));
    expect(done).toBeFalse();
    tick(1000);
    httpMock.expectOne('/assets/config.json').flush({ apiBaseUrl: 'https://api.example.com' });
    expect(done).toBeTrue();
    expect(service.apiBaseUrl).toBe('https://api.example.com');
  }));

  it('starts with the defaults when there is no config file', () => {
    let done = false;
    service.load().subscribe(() => (done = true));
    httpMock.expectOne('/assets/config.json').flush('', { status: 404, statusText: 'Not Found' });
    expect(done).toBeTrue();
  });

  it('asks the API nothing in local mode', () => {
    load({ ...STALE, authMode: 'local' });
    expect(service.authMode).toBe('local');
  });
});
