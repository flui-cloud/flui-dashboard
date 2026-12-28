import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { lastValueFrom, Observable, of, throwError } from 'rxjs';
import { rememberTold, toldHere } from '../utils/push-device';
import { AuthService } from './auth.service';
import { AppConfigService } from './app-config.service';
import { LocalAuthService } from './local-auth.service';
import { OidcAuthService } from './oidc-auth.service';
import { WebSessionService } from './web-session.service';
import { AuthService as ApiAuthService } from '../api/api/auth.service';
import { PAGE_NAVIGATOR } from '../utils/page-navigator';

const PERSON = { userId: 'u1', email: 'ada@example.test', isAdmin: false };

describe('AuthService with a session kept by the API', () => {
  let me: () => Observable<unknown>;
  let went: string[];
  let webSession: jasmine.SpyObj<WebSessionService>;
  let oidc: jasmine.SpyObj<OidcAuthService>;

  const build = (authMode: 'oidc' | 'local' = 'oidc', visitor = false) => {
    went = [];
    webSession = jasmine.createSpyObj<WebSessionService>('WebSessionService', ['password', 'end']);
    webSession.password.and.returnValue(of({ returnTo: '/' }));
    webSession.end.and.returnValue(of({ url: 'https://id.example.test/end' }));
    oidc = jasmine.createSpyObj<OidcAuthService>('OidcAuthService', [
      'isVisitorSession',
      'isAuthenticated',
      'getToken',
      'logout',
      'login',
    ]);
    oidc.isVisitorSession.and.returnValue(visitor);
    oidc.isAuthenticated.and.returnValue(visitor);
    oidc.getToken.and.returnValue('visitor-token');
    TestBed.configureTestingModule({
      providers: [
        { provide: AppConfigService, useValue: { authMode, simulation: false } },
        { provide: LocalAuthService, useValue: { getToken: () => 'old-token' } },
        { provide: OidcAuthService, useValue: oidc },
        { provide: WebSessionService, useValue: webSession },
        { provide: ApiAuthService, useValue: { authControllerMe: () => me() } },
        { provide: PAGE_NAVIGATOR, useValue: (url: string) => went.push(url) },
      ],
    });
    return TestBed.inject(AuthService);
  };

  const refused = (status: number) => () =>
    throwError(() => new HttpErrorResponse({ status, statusText: 'x' }));

  it('is signed in when the API says who is there, and never has a token', () => {
    me = () => of(PERSON);
    const auth = build();
    expect(auth.isUserAuthenticated()).toBeFalse();
    auth.loadCurrentUser().subscribe();
    expect(auth.isUserAuthenticated()).toBeTrue();
    expect(auth.currentUser()?.userId).toBe('u1');
    expect(auth.getToken()).toBeNull();
  });

  it('is signed out when the API refuses', () => {
    me = refused(401);
    const auth = build();
    auth.loadCurrentUser().subscribe();
    expect(auth.state()).toBe('out');
  });

  for (const status of [0, 503]) {
    it(`does not call a person signed out because nobody answered (${status})`, () => {
      me = refused(status);
      const auth = build();
      auth.loadCurrentUser().subscribe();
      expect(auth.state()).toBe('unknown');
    });
  }

  it('keeps who is signed in while the API is away for a moment', () => {
    me = () => of(PERSON);
    const auth = build();
    auth.loadCurrentUser().subscribe();
    me = refused(503);
    auth.loadCurrentUser().subscribe();
    expect(auth.state()).toBe('in');
    expect(auth.currentUser()?.userId).toBe('u1');
  });

  it('signs in with a password and asks who that is', () => {
    me = () => of(PERSON);
    const auth = build('local');
    auth.login('ada@example.test', 'secret-1').subscribe();
    expect(webSession.password).toHaveBeenCalledWith('ada@example.test', 'secret-1');
    expect(auth.isUserAuthenticated()).toBeTrue();
    expect(auth.getToken()).toBeNull();
  });

  it('leaves the page when signing out, for the provider when there is one', async () => {
    me = () => of(PERSON);
    const auth = build();
    auth.loadCurrentUser().subscribe();
    rememberTold({ user: 'u1', browser: 's1', everything: false });
    await lastValueFrom(auth.logout());
    expect(toldHere()).toBeNull();
    expect(went).toEqual(['https://id.example.test/end']);
    expect(auth.currentUser()).toBeNull();
  });

  it('stays signed in when signing out did not reach the API', () => {
    me = () => of(PERSON);
    const auth = build();
    auth.loadCurrentUser().subscribe();
    webSession.end.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    let failed = false;
    auth.logout().subscribe({ error: () => (failed = true) });
    expect(failed).toBeTrue();
    expect(went).toEqual([]);
    expect(auth.isUserAuthenticated()).toBeTrue();
  });

  it('uses the token of a demo visit, and ends it at the provider', () => {
    me = () => of(PERSON);
    const auth = build('oidc', true);
    auth.refreshAuthState();
    expect(auth.isAuthenticated()).toBeTrue();
    expect(auth.getToken()).toBe('visitor-token');
    auth.logout().subscribe();
    expect(oidc.logout).toHaveBeenCalled();
    expect(webSession.end).not.toHaveBeenCalled();
  });
});
