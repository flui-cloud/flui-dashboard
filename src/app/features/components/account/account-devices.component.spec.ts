import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { PAGE_NAVIGATOR } from '../../../core/utils/page-navigator';
import { AccountOverview, AccountService } from '../../service/account.service';
import { AccountDevicesComponent } from './account-devices.component';

describe('AccountDevicesComponent', () => {
  let api: jasmine.SpyObj<AccountService>;
  let went: string[];

  const build = (security: Partial<AccountOverview['security']> = {}) => {
    api = jasmine.createSpyObj<AccountService>('AccountService', [
      'addDevice',
      'removePasskey',
      'removeSecurityKey',
    ]);
    api.addDevice.and.returnValue(of({ url: 'https://auth.example.test/x#t' }));
    api.removePasskey.and.returnValue(of({}));
    api.removeSecurityKey.and.returnValue(of({}));
    went = [];
    TestBed.configureTestingModule({
      imports: [AccountDevicesComponent],
      providers: [
        { provide: AccountService, useValue: api },
        { provide: PAGE_NAVIGATOR, useValue: (url: string) => went.push(url) },
      ],
    });
    const fixture = TestBed.createComponent(AccountDevicesComponent);
    fixture.componentRef.setInput('overview', {
      security: {
        password: true,
        totp: false,
        passkeys: [],
        securityKeys: [],
        links: [],
        ...security,
      },
    });
    let changes = 0;
    fixture.componentInstance.changed.subscribe(() => changes++);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const press = (label: string, at = 0) => {
      [...el.querySelectorAll('button')]
        .filter((button) => button.textContent?.trim() === label)
        [at].click();
      fixture.detectChanges();
    };
    const type = async (password: string) => {
      await fixture.whenStable();
      const input = el.querySelector('input') as HTMLInputElement;
      input.value = password;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { el, press, type, changes: () => changes, fixture };
  };

  it('asks for the password, then sends the person to sign in again', async () => {
    const { press, type } = build();
    press('Add');
    expect(api.addDevice).not.toHaveBeenCalled();
    await type('pw');
    press('Continue');
    expect(api.addDevice).toHaveBeenCalledOnceWith('pw');
    expect(went).toEqual(['https://auth.example.test/x#t']);
  });

  it('removes a device and a passkey each by its own call, with the password', async () => {
    const { press, type, changes } = build({
      securityKeys: [{ id: 'd', name: 'Phone', ready: true }],
      passkeys: [{ id: 'p', name: 'Mac', ready: true }],
    });
    press('Remove', 1);
    await type('pw');
    press('Remove', 1);
    expect(api.removePasskey).toHaveBeenCalledOnceWith('p', 'pw');
    press('Remove', 0);
    await type('pw');
    press('Remove', 0);
    expect(api.removeSecurityKey).toHaveBeenCalledOnceWith('d', 'pw');
    expect(changes()).toBe(2);
  });

  it('offers nothing to add to an account that signs in without a password', () => {
    expect(build({ password: false }).el.querySelector('[data-testid="add-device"]')).toBeNull();
  });

  it('says why it did not work and stays there', async () => {
    const { el, press, type } = build();
    api.addDevice.and.returnValue(
      throwError(() => ({ error: { message: 'Sign-in is still being set up.' } })),
    );
    press('Add');
    await type('pw');
    press('Continue');
    expect(el.querySelector('[data-testid="device-error"]')?.textContent).toContain('being set up');
    expect(went).toEqual([]);
  });
});
