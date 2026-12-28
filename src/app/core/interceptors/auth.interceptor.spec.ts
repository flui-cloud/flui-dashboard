import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from '../services/auth.service';
import { LocalAuthService } from '../services/local-auth.service';
import { OidcAuthService } from '../services/oidc-auth.service';
import { SessionOverService } from '../services/session-over.service';
import { AppConfigService } from '../services/app-config.service';
import { VisitEndService } from '../services/visit-end.service';
import { SandboxService } from '../services/sandbox.service';

describe('authInterceptor and a visitor asked to sign in', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let renewed: number;

  beforeEach(() => {
    renewed = 0;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AppConfigService,
          useValue: { authMode: 'oidc', apiBaseUrl: 'https://api.example.test' },
        },
        { provide: AuthService, useValue: { getToken: () => 'token' } },
        { provide: SessionOverService, useValue: {} },
        { provide: LocalAuthService, useValue: {} },
        {
          provide: OidcAuthService,
          useValue: {
            hasRefreshToken: () => true,
            renewToken: () => {
              renewed++;
              return of('fresh');
            },
          },
        },
        { provide: Router, useValue: { navigate: () => undefined } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('keeps the session and hands the refusal back as it came', () => {
    let code = '';
    http.post('https://api.example.test/api/v1/sandbox/keep', {}).subscribe({
      error: (e) => (code = e.error.code),
    });
    backend
      .expectOne('https://api.example.test/api/v1/sandbox/keep')
      .flush(
        { statusCode: 401, code: 'SANDBOX_SIGN_IN_REQUIRED', message: 'Sign in' },
        { status: 401, statusText: 'Unauthorized' },
      );

    expect(code).toBe('SANDBOX_SIGN_IN_REQUIRED');
    expect(renewed).toBe(0);
  });

  it('still renews the token on any other 401', () => {
    http.get('https://api.example.test/api/v1/auth/me').subscribe({ error: () => undefined });
    backend
      .expectOne('https://api.example.test/api/v1/auth/me')
      .flush(
        { statusCode: 401, message: 'jwt expired' },
        { status: 401, statusText: 'Unauthorized' },
      );
    backend.expectOne('https://api.example.test/api/v1/auth/me').flush({ ok: true });

    expect(renewed).toBe(1);
  });
});

describe('authInterceptor when a visit is over', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let oidc: jasmine.SpyObj<OidcAuthService>;
  let router: jasmine.SpyObj<Router>;
  let sandbox: jasmine.SpyObj<SandboxService>;

  beforeEach(() => {
    oidc = jasmine.createSpyObj<OidcAuthService>('OidcAuthService', [
      'hasRefreshToken',
      'renewToken',
      'dropVisit',
      'login',
    ]);
    oidc.hasRefreshToken.and.returnValue(true);
    oidc.renewToken.and.returnValue(of('fresh'));
    oidc.login.and.returnValue(of(void 0));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.resolveTo(true);
    sandbox = jasmine.createSpyObj<SandboxService>('SandboxService', ['forget']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AppConfigService,
          useValue: { authMode: 'oidc', apiBaseUrl: 'https://api.example.test' },
        },
        { provide: AuthService, useValue: { getToken: () => 'token' } },
        { provide: SessionOverService, useValue: {} },
        { provide: LocalAuthService, useValue: {} },
        { provide: OidcAuthService, useValue: oidc },
        { provide: Router, useValue: router },
        { provide: SandboxService, useValue: sandbox },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const refuse = (code: string) => {
    let seen = '';
    http
      .get('https://api.example.test/api/v1/applications')
      .subscribe({ error: (e) => (seen = e.error.code) });
    backend
      .expectOne('https://api.example.test/api/v1/applications')
      .flush(
        { statusCode: 401, code, message: 'over' },
        { status: 401, statusText: 'Unauthorized' },
      );
    return seen;
  };

  it('starts a new visit when the old one ended, without renewing or the normal sign-in', fakeAsync(() => {
    expect(refuse('VISITOR_GONE')).toBe('VISITOR_GONE');
    flushMicrotasks();
    expect(oidc.dropVisit).toHaveBeenCalledTimes(1);
    expect(sandbox.forget).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/try'], {
      queryParams: { ended: '1' },
      replaceUrl: true,
    });
    expect(oidc.renewToken).not.toHaveBeenCalled();
    expect(oidc.login).not.toHaveBeenCalled();
  }));

  it('signs in normally when the visit became an account', fakeAsync(() => {
    expect(refuse('VISITOR_MERGED')).toBe('VISITOR_MERGED');
    flushMicrotasks();
    expect(oidc.dropVisit).toHaveBeenCalledTimes(1);
    expect(sandbox.forget).toHaveBeenCalledTimes(1);
    expect(oidc.login).toHaveBeenCalledTimes(1);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(oidc.renewToken).not.toHaveBeenCalled();
  }));

  it('ends the visit once even when several calls are refused together', fakeAsync(() => {
    refuse('VISITOR_GONE');
    refuse('VISITOR_GONE');
    flushMicrotasks();
    expect(oidc.dropVisit).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledTimes(1);
  }));
});

describe('authInterceptor with a session kept by the API', () => {
  const API = 'https://api.example.test/api/v1';
  let http: HttpClient;
  let backend: HttpTestingController;
  let over: jasmine.SpyObj<SessionOverService>;
  let signedIn: boolean;

  beforeEach(() => {
    signedIn = true;
    over = jasmine.createSpyObj<SessionOverService>('SessionOverService', ['end', 'confirm']);
    over.confirm.and.resolveTo('in');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { authMode: 'oidc' } },
        {
          provide: AuthService,
          useValue: { getToken: () => null, isUserAuthenticated: () => signedIn },
        },
        { provide: LocalAuthService, useValue: {} },
        { provide: OidcAuthService, useValue: {} },
        { provide: SessionOverService, useValue: over },
        { provide: VisitEndService, useValue: {} },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const refused = (path: string, body: object = { statusCode: 401 }) => {
    let failed = false;
    http.get(`${API}${path}`).subscribe({ error: () => (failed = true) });
    const call = backend.expectOne(`${API}${path}`);
    call.flush(body, { status: 401, statusText: 'Unauthorized' });
    expect(failed).toBeTrue();
    return call.request;
  };

  it('sends the cookie and no credential the page could read', () => {
    http.get(`${API}/applications`).subscribe();
    const { request } = backend.expectOne(`${API}/applications`);
    expect(request.withCredentials).toBeTrue();
    expect(request.headers.has('Authorization')).toBeFalse();
  });

  it('goes to sign in when the API says the session is over, and never repeats the call', () => {
    refused('/applications', { statusCode: 401, code: 'SESSION_ENDED' });
    expect(over.end).toHaveBeenCalledTimes(1);
  });

  it('asks first when a 401 may be about that call alone', () => {
    refused('/auth/change-password');
    expect(over.end).not.toHaveBeenCalled();
    expect(over.confirm).toHaveBeenCalledTimes(1);
  });

  it('leaves the answer to whoever asked who is there or was signing in', () => {
    refused('/auth/me', { statusCode: 401, code: 'SESSION_ENDED' });
    refused('/auth/web-session/finish');
    expect(over.end).not.toHaveBeenCalled();
    expect(over.confirm).not.toHaveBeenCalled();
  });

  it('asks nothing for somebody who was not signed in', () => {
    signedIn = false;
    refused('/applications');
    expect(over.confirm).not.toHaveBeenCalled();
  });
});
