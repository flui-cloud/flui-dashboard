import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { TryComponent } from './try.component';
import { AppConfigService, VisitorEntry } from '../../../../core/services/app-config.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OidcAuthService } from '../../../../core/services/oidc-auth.service';
import { TurnstileService } from './turnstile.service';
import { INVITE_KEY, pendingInvitation } from '../../../../core/services/trial-invitation.service';
import { REDIRECT_KEY, consumeLoginRedirect } from '../../../../core/utils/safe-redirect';

const ADMISSION = 'http://api/api/v1/sandbox/visitor/admission';

describe('TryComponent on a computer of its own', () => {
  const SESSION = 'http://api/demo/session';
  const build = (query: Record<string, string>, signedIn = false) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: OidcAuthService, useValue: {} },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
        {
          provide: AuthService,
          useValue: { isUserAuthenticated: () => signedIn, refreshAuthState: () => undefined },
        },
        { provide: AppConfigService, useValue: { apiBaseUrl: 'http://api', simulation: true } },
      ],
    });
    const router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const fixture = TestBed.createComponent(TryComponent);
    fixture.detectChanges();
    flushMicrotasks();
    return { fixture, router, http: TestBed.inject(HttpTestingController) };
  };

  afterEach(() => localStorage.removeItem('flui_access_token'));

  it('opens the scenario without asking who is there', fakeAsync(() => {
    const { http, router } = build({ scenario: 'cluster-growth' });
    const call = http.expectOne(SESSION);
    expect(call.request.headers.get('x-flui-demo')).toBe('1');
    call.flush({ access_token: 'a.b.c' });
    flushMicrotasks();
    expect(localStorage.getItem('flui_access_token')).toBe('a.b.c');
    expect(router.navigateByUrl).toHaveBeenCalledWith(
      '/cluster/00000000-0000-4000-8000-000000000001/scaling',
      { replaceUrl: true },
    );
  }));

  it('goes back to the request an agent sent the person to', fakeAsync(() => {
    const { router } = build({ redirect: '/agents/requests/r-1?from=agent' }, true);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/agents/requests/r-1?from=agent', {
      replaceUrl: true,
    });
  }));

  it('never leaves for another site', fakeAsync(() => {
    for (const redirect of ['https://flui.cloud.example', '//example.com', 'https://flui.cloud']) {
      TestBed.resetTestingModule();
      const { router } = build({ redirect }, true);
      expect(router.navigateByUrl).toHaveBeenCalledWith('/', { replaceUrl: true });
    }
  }));

  it('says so when the demo is not answering', fakeAsync(() => {
    const { fixture, http } = build({});
    http.expectOne(SESSION).error(new ProgressEvent('error'));
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('The demo is not answering');
  }));
});

describe('TryComponent', () => {
  let oidc: jasmine.SpyObj<OidcAuthService>;
  let turnstile: jasmine.SpyObj<TurnstileService>;
  let http: HttpTestingController;
  let router: Router;

  const build = (
    entry: VisitorEntry,
    signedIn = false,
    ended = false,
    invite: string | null = null,
    scenario: { id: string; visitor?: boolean } | null = null,
  ) => {
    oidc = jasmine.createSpyObj<OidcAuthService>('OidcAuthService', [
      'loginAsVisitor',
      'login',
      'isVisitorSession',
    ]);
    oidc.isVisitorSession.and.returnValue(scenario?.visitor === true);
    oidc.loginAsVisitor.and.resolveTo();
    oidc.login.and.returnValue(of(void 0));
    turnstile = jasmine.createSpyObj<TurnstileService>('TurnstileService', ['token']);
    turnstile.token.and.resolveTo('cf-token');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: OidcAuthService, useValue: oidc },
        { provide: TurnstileService, useValue: turnstile },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                ...(ended ? { ended: '1' } : {}),
                ...(invite ? { invite } : {}),
                ...(scenario ? { scenario: scenario.id } : {}),
              }),
            },
          },
        },
        { provide: AuthService, useValue: { isUserAuthenticated: () => signedIn } },
        {
          provide: AppConfigService,
          useValue: { apiBaseUrl: 'http://api', visitorEntry: () => of(entry) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const fixture = TestBed.createComponent(TryComponent);
    fixture.detectChanges();
    flushMicrotasks();
    return fixture;
  };

  afterEach(() => {
    http.verify();
    localStorage.removeItem(INVITE_KEY);
    sessionStorage.removeItem(REDIRECT_KEY);
  });

  describe('a link to a scenario', () => {
    const entry = { clientId: 'try-web', turnstileSiteKey: null };
    const NETWORK = '/cluster/example-cluster-1/network';

    it('is kept until the sign-in comes back', fakeAsync(() => {
      build(entry, false, false, null, { id: 'network-and-firewall' });
      http.expectOne(ADMISSION).flush({ nonce: 'n-1', expiresInSeconds: 60 });
      flushMicrotasks();
      expect(consumeLoginRedirect()).toBe(NETWORK);
    }));

    it('opens at once for a visitor already inside', fakeAsync(() => {
      build(entry, true, false, null, { id: 'network-and-firewall', visitor: true });
      expect(router.navigateByUrl).toHaveBeenCalledWith(NETWORK, { replaceUrl: true });
    }));

    it('takes a person with an account to their own home', fakeAsync(() => {
      build(entry, true, false, null, { id: 'network-and-firewall' });
      expect(router.navigateByUrl).toHaveBeenCalledWith('/', { replaceUrl: true });
    }));

    it('ignores an id that is not in the catalogue', fakeAsync(() => {
      build(entry, true, false, null, { id: '//evil.example/x', visitor: true });
      expect(router.navigateByUrl).toHaveBeenCalledWith('/', { replaceUrl: true });
    }));

    it('leaves nothing behind when the visit is refused', fakeAsync(() => {
      build(entry, false, false, null, { id: 'topology' });
      http.expectOne(ADMISSION).flush(null, { status: 429, statusText: 'Too Many Requests' });
      flushMicrotasks();
      expect(sessionStorage.getItem(REDIRECT_KEY)).toBeNull();
    }));
  });

  it('admits the visitor and signs them in with the nonce', fakeAsync(() => {
    build({ clientId: 'try-web', turnstileSiteKey: null });
    const req = http.expectOne(ADMISSION);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush({ nonce: 'n-1', expiresInSeconds: 60 });
    flushMicrotasks();
    expect(oidc.loginAsVisitor).toHaveBeenCalledWith('try-web', 'n-1');
  }));

  it('says in one line that the last visit ended while opening a new one', fakeAsync(() => {
    const fixture = build({ clientId: 'try-web', turnstileSiteKey: null }, false, true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Your visit ended. Here is a new one.',
    );
    http.expectOne(ADMISSION).flush({ nonce: 'n-3', expiresInSeconds: 60 });
    flushMicrotasks();
    expect(oidc.loginAsVisitor).toHaveBeenCalledWith('try-web', 'n-3');
  }));

  it('says nothing about an ended visit on a first one', fakeAsync(() => {
    const fixture = build({ clientId: 'try-web', turnstileSiteKey: null });
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Your visit ended');
    http.expectOne(ADMISSION).flush({ nonce: 'n-4', expiresInSeconds: 60 });
    flushMicrotasks();
  }));

  it('passes the challenge token when a site key is set', fakeAsync(() => {
    build({ clientId: 'try-web', turnstileSiteKey: 'site' });
    expect(turnstile.token).toHaveBeenCalledWith('site', jasmine.any(HTMLElement));
    const req = http.expectOne(ADMISSION);
    expect(req.request.body).toEqual({ turnstileToken: 'cf-token' });
    req.flush({ nonce: 'n-2', expiresInSeconds: 60 });
    flushMicrotasks();
    expect(oidc.loginAsVisitor).toHaveBeenCalledWith('try-web', 'n-2');
  }));

  it('falls back to the normal sign-in when visitors are off', fakeAsync(() => {
    build({ clientId: null, turnstileSiteKey: null });
    http.expectNone(ADMISSION);
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
    expect(oidc.loginAsVisitor).not.toHaveBeenCalled();
  }));

  it('takes somebody already signed in straight home', fakeAsync(() => {
    build({ clientId: 'try-web', turnstileSiteKey: null }, true);
    http.expectNone(ADMISSION);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/', { replaceUrl: true });
  }));

  it('keeps the invitation code from the link before anything else', fakeAsync(() => {
    build({ clientId: 'try-web', turnstileSiteKey: null }, true, false, 'B'.repeat(32));
    expect(pendingInvitation()).toBe('B'.repeat(32));
  }));

  it('sends a refused visitor to the sign-in page with the reason', fakeAsync(() => {
    build({ clientId: 'try-web', turnstileSiteKey: null });
    http
      .expectOne(ADMISSION)
      .flush({ code: 'SANDBOX_VISITORS_LIMIT' }, { status: 429, statusText: 'Too Many Requests' });
    flushMicrotasks();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { visitor: 'refused', reason: 'limit' },
      replaceUrl: true,
    });
    expect(oidc.loginAsVisitor).not.toHaveBeenCalled();
  }));

  it('reports an unexpected failure as an error', fakeAsync(() => {
    build({ clientId: 'try-web', turnstileSiteKey: null });
    http.expectOne(ADMISSION).flush({}, { status: 500, statusText: 'Server Error' });
    flushMicrotasks();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { visitor: 'refused', reason: 'error' },
      replaceUrl: true,
    });
  }));
});
