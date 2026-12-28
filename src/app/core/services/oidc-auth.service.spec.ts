import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { AuthConfig, OAuthService } from 'angular-oauth2-oidc';
import { OIDC_CLIENT_KEY, OidcAuthService } from './oidc-auth.service';
import { AppConfigService } from './app-config.service';
import { WebSessionService } from './web-session.service';
import { PAGE_NAVIGATOR } from '../utils/page-navigator';
import { Configuration } from '../api/configuration';

describe('OidcAuthService', () => {
  let oauth: jasmine.SpyObj<OAuthService>;
  let service: OidcAuthService;
  let webSession: jasmine.SpyObj<WebSessionService>;
  let went: string[];

  const lastConfig = (): AuthConfig => oauth.configure.calls.mostRecent().args[0];

  beforeEach(() => {
    sessionStorage.removeItem(OIDC_CLIENT_KEY);
    oauth = jasmine.createSpyObj<OAuthService>('OAuthService', [
      'configure',
      'loadDiscoveryDocument',
      'loadDiscoveryDocumentAndTryLogin',
      'initCodeFlow',
      'logOut',
    ]);
    oauth.loadDiscoveryDocument.and.resolveTo({} as never);
    oauth.loadDiscoveryDocumentAndTryLogin.and.resolveTo(true);
    went = [];
    webSession = jasmine.createSpyObj<WebSessionService>('WebSessionService', ['start']);
    webSession.start.and.returnValue(of({ url: 'https://id.test/authorize?state=s' }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: OAuthService, useValue: oauth },
        { provide: WebSessionService, useValue: webSession },
        { provide: PAGE_NAVIGATOR, useValue: (url: string) => went.push(url) },
        {
          provide: Configuration,
          useValue: new Configuration({ basePath: 'https://api.test', withCredentials: true }),
        },
        {
          provide: AppConfigService,
          useValue: { get: () => ({ oidcIssuer: 'https://id.test', oidcClientId: 'web' }) },
        },
      ],
    });
    service = TestBed.inject(OidcAuthService);
  });

  afterEach(() => sessionStorage.removeItem(OIDC_CLIENT_KEY));

  it('starts a visitor flow with the visitor client and the admission nonce', async () => {
    await service.loginAsVisitor('try-web', 'nonce-1');

    expect(lastConfig().clientId).toBe('try-web');
    expect(lastConfig().scope).toContain('offline_access');
    expect(oauth.loadDiscoveryDocument).toHaveBeenCalled();
    expect(oauth.initCodeFlow).toHaveBeenCalledWith(undefined, { login_hint: 'nonce-1' });
    expect(service.isVisitorSession()).toBeTrue();
  });

  it('remembers the visitor client for the callback after the redirect', async () => {
    await service.loginAsVisitor('try-web', 'nonce-1');
    oauth.configure.calls.reset();

    await TestBed.runInInjectionContext(() => new OidcAuthService()).init();

    expect(lastConfig().clientId).toBe('try-web');
    expect(oauth.loadDiscoveryDocumentAndTryLogin).toHaveBeenCalled();
  });

  it('does nothing at start for a browser without a visit', async () => {
    await service.init();
    expect(oauth.configure).not.toHaveBeenCalled();
    expect(oauth.loadDiscoveryDocumentAndTryLogin).not.toHaveBeenCalled();
  });

  it('signs in through the API, dropping the visit first', async () => {
    await service.loginAsVisitor('try-web', 'nonce-1');
    oauth.initCodeFlow.calls.reset();

    service.login({ returnTo: '/apps' }).subscribe();

    expect(oauth.logOut.calls.mostRecent().args[0] as unknown).toBe(true);
    expect(service.isVisitorSession()).toBeFalse();
    expect(webSession.start).toHaveBeenCalledWith({ returnTo: '/apps' });
    expect(went).toEqual(['https://id.test/authorize?state=s']);
    expect(oauth.initCodeFlow).not.toHaveBeenCalled();
  });

  it('forgets an ended visit, its cookie included', async () => {
    await service.loginAsVisitor('try-web', 'nonce-1');

    service.dropVisit();

    expect(oauth.logOut.calls.mostRecent().args[0] as unknown).toBe(true);
    const req = TestBed.inject(HttpTestingController).expectOne(
      'https://api.test/api/v1/auth/oidc-logout',
    );
    expect(req.request.withCredentials).toBeTrue();
    req.flush({ success: true });
    expect(service.isVisitorSession()).toBeFalse();
  });

  it('clears the session cookie at the API, not at the dashboard, before signing out', () => {
    service.logout();

    const req = TestBed.inject(HttpTestingController).expectOne(
      'https://api.test/api/v1/auth/oidc-logout',
    );
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBeTrue();
    expect(oauth.logOut).not.toHaveBeenCalled();
    req.flush({ success: true });
    expect(oauth.logOut).toHaveBeenCalled();
  });
});
