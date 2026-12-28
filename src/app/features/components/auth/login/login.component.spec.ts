import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService, SignInState } from '../../../../core/services/auth.service';
import { AppConfigService } from '../../../../core/services/app-config.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { INSTALL_FLUI_URL } from '../../../../core/utils/install-flui';

describe('LoginComponent with an identity provider', () => {
  const setUp = (query: Record<string, string>, state: SignInState = 'out') => {
    const current = signal(state);
    const auth = jasmine.createSpyObj<AuthService>('AuthService', ['login', 'loadCurrentUser'], {
      state: current,
    });
    auth.login.and.returnValue(of(void 0));
    auth.loadCurrentUser.and.returnValue(of(void 0));
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: AppConfigService, useValue: { authMode: 'oidc' } },
        { provide: ThemeService, useValue: { isDarkMode: () => true } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: query, queryParamMap: convertToParamMap(query) },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return { fixture, auth, current, el: fixture.nativeElement as HTMLElement };
  };

  it('goes straight to the identity provider', () => {
    const { auth, el } = setUp({});
    expect(auth.login).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[data-testid="signed-out"]')).toBeNull();
  });

  it('after signing out, waits for the person instead of hanging on a redirect', () => {
    const { auth, el, fixture } = setUp({ loggedOut: 'true' });
    expect(auth.login).not.toHaveBeenCalled();
    expect(el.textContent).not.toContain('Redirecting to authentication provider');
    const button = el.querySelector<HTMLButtonElement>('[data-testid="signed-out"] button');
    expect(button).not.toBeNull();
    button!.click();
    fixture.detectChanges();
    expect(auth.login).toHaveBeenCalledTimes(1);
  });

  it('when the demo turns a visitor away, offers to try again or install Flui', () => {
    const { auth, el } = setUp({ visitor: 'refused', reason: 'limit' });
    expect(auth.login).not.toHaveBeenCalled();
    const card = el.querySelector('[data-testid="visitor-refused"]')!;
    expect(card.textContent).toContain('The demo is busy right now. Try again in a minute.');
    expect(card.textContent).not.toContain('sign in');
    expect(card.querySelector('a[routerLink="/try"], a[href="/try"]')).not.toBeNull();
    const install = card.querySelector<HTMLAnchorElement>('[data-testid="install-flui"]')!;
    expect(install.getAttribute('href')).toBe(INSTALL_FLUI_URL);
    expect(install.target).toBe('_blank');
  });

  it('does not send anybody to sign in only because nobody answered', () => {
    const { auth, el, fixture, current } = setUp({ redirect: '/apps' }, 'unknown');
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    expect(auth.login).not.toHaveBeenCalled();
    const button = el.querySelector<HTMLButtonElement>('[data-testid="no-answer"] button')!;
    button.click();
    fixture.detectChanges();
    expect(auth.login).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    current.set('in');
    button.click();
    expect(navigate).toHaveBeenCalledWith('/apps', { replaceUrl: true });
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('does not sign in again by itself somebody who signed out', () => {
    const { auth, el } = setUp({ loggedOut: 'true' }, 'unknown');
    globalThis.dispatchEvent(new Event('online'));
    expect(el.querySelector('[data-testid="signed-out"]')).not.toBeNull();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('goes on by itself when the network is back', () => {
    const { current } = setUp({ redirect: '/apps' }, 'unknown');
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    current.set('in');
    globalThis.dispatchEvent(new Event('online'));
    expect(navigate).toHaveBeenCalledOnceWith('/apps', { replaceUrl: true });
  });

  it('says so when the sign-in could not start', () => {
    const { fixture, el, auth } = setUp({ loggedOut: 'true' });
    auth.login.and.returnValue(throwError(() => new Error('503')));
    el.querySelector<HTMLButtonElement>('[data-testid="signed-out"] button')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="no-answer"]')).not.toBeNull();
  });
});
