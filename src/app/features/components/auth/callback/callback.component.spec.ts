import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CallbackComponent } from './callback.component';
import { AuthService } from '../../../../core/services/auth.service';
import { AuthService as ApiAuthService } from '../../../../core/api/api/auth.service';
import { OidcAuthService } from '../../../../core/services/oidc-auth.service';
import { WebSessionService } from '../../../../core/services/web-session.service';
import { AccountService } from '../../../service/account.service';
import { PAGE_NAVIGATOR } from '../../../../core/utils/page-navigator';
import { REDIRECT_KEY } from '../../../../core/utils/safe-redirect';

describe('CallbackComponent', () => {
  let navigate: jasmine.Spy;
  let went: string[];
  let finish: jasmine.Spy;
  let login: jasmine.Spy;
  let confirmDevice: jasmine.Spy;

  const open = async (
    query: Record<string, string>,
    options: { finish?: unknown; device?: unknown; kept?: boolean; already?: boolean } = {},
  ) => {
    went = [];
    let signedIn = options.already ?? false;
    finish = jasmine
      .createSpy('finish')
      .and.returnValue(options.finish ?? of({ returnTo: '/apps/a1' }));
    login = jasmine.createSpy('login').and.returnValue(of(void 0));
    confirmDevice = jasmine
      .createSpy('confirmDevice')
      .and.returnValue(options.device ?? of({ url: 'https://auth.example.test/add#t' }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
        {
          provide: AuthService,
          useValue: {
            isUserAuthenticated: () => signedIn,
            state: () => (signedIn ? 'in' : 'out'),
            loadCurrentUser: () => {
              signedIn = options.kept ?? true;
              return of(void 0);
            },
          },
        },
        { provide: ApiAuthService, useValue: {} },
        { provide: OidcAuthService, useValue: { isVisitorSession: () => false, login } },
        { provide: WebSessionService, useValue: { finish } },
        { provide: AccountService, useValue: { confirmDevice } },
        { provide: PAGE_NAVIGATOR, useValue: (url: string) => went.push(url) },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    const fixture = TestBed.createComponent(CallbackComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const refused = (status: number, code?: string) =>
    throwError(() => new HttpErrorResponse({ status, error: { statusCode: status, code } }));

  beforeEach(() => sessionStorage.removeItem(REDIRECT_KEY));

  it('finishes once and takes the place of the address with the code', async () => {
    await open({ state: 's', code: 'c' });
    expect(finish).toHaveBeenCalledOnceWith({ state: 's', code: 'c' });
    expect(navigate).toHaveBeenCalledOnceWith('/apps/a1', { replaceUrl: true });
  });

  it('goes back to the page the person was sent to sign in from', async () => {
    sessionStorage.setItem(REDIRECT_KEY, '/agents/requests/r1');
    await open({ state: 's', code: 'c' });
    expect(navigate).toHaveBeenCalledOnceWith('/agents/requests/r1', { replaceUrl: true });
  });

  it('opens the dashboard when the link is opened again by somebody signed in', async () => {
    await open(
      { state: 's', code: 'c' },
      { finish: refused(401, 'SIGN_IN_EXPIRED'), already: true },
    );
    expect(navigate).toHaveBeenCalledOnceWith('/', { replaceUrl: true });
  });

  it('goes on to add the device, without signing in anew', async () => {
    await open({ state: 'device.s', code: 'c' }, { already: true });
    expect(confirmDevice).toHaveBeenCalledOnceWith({ state: 'device.s', code: 'c' });
    expect(went).toEqual(['https://auth.example.test/add#t']);
    expect(finish).not.toHaveBeenCalled();
  });

  it('leads back to the account when the device could not be added', async () => {
    const el = await open(
      { state: 'device.s', code: 'c' },
      { already: true, device: refused(401) },
    );
    expect(el.textContent).toContain('This device was not added');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/account');
  });

  it('tells apart what went wrong', async () => {
    const cases: Array<[unknown, string]> = [
      [refused(401, 'SIGN_IN_EXPIRED'), 'This sign-in cannot be used any more'],
      [refused(503), 'Sign-in is not answering'],
      [refused(403), 'This account cannot open Flui'],
      [refused(400), 'Sign-in was not completed'],
    ];
    for (const [answer, text] of cases) {
      TestBed.resetTestingModule();
      const el = await open({ state: 's', code: 'c' }, { finish: answer });
      expect(el.textContent).toContain(text);
      expect(navigate).not.toHaveBeenCalled();
    }
  });

  it('offers another account to one that has no access', async () => {
    const el = await open({ state: 's', code: 'c' }, { finish: refused(403) });
    el.querySelector<HTMLButtonElement>('button')!.click();
    expect(login).toHaveBeenCalledWith({ switchAccount: true });
  });

  it('says so when the browser did not keep the cookie, instead of going round', async () => {
    const el = await open({ state: 's', code: 'c' }, { kept: false });
    expect(el.textContent).toContain('Your browser did not keep the sign-in');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('finishes nothing without an answer from the provider', async () => {
    const el = await open({ error: 'access_denied', state: 's' });
    expect(finish).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Sign-in was not completed');
  });
});
