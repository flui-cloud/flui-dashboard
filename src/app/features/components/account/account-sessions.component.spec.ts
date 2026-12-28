import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AccountService as AccountApi } from '../../../core/api/api/account.service';
import { AccountSessionsComponent } from './account-sessions.component';

const session = (id: string, current = false) => ({
  id,
  device: `Chrome on ${id}`,
  createdAt: new Date().toISOString(),
  lastSeenAt: new Date().toISOString(),
  expiresAt: new Date().toISOString(),
  current,
});

describe('the browsers signed in to an account', () => {
  let api: jasmine.SpyObj<AccountApi>;

  const build = () => {
    TestBed.configureTestingModule({
      imports: [AccountSessionsComponent],
      providers: [{ provide: AccountApi, useValue: api }],
    });
    const fixture = TestBed.createComponent(AccountSessionsComponent);
    fixture.detectChanges();
    const all = (id: string) =>
      Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`)) as HTMLElement[];
    return { fixture, all };
  };

  beforeEach(() => {
    api = jasmine.createSpyObj<AccountApi>('AccountApi', [
      'accountSessionsControllerList',
      'accountSessionsControllerEndOne',
      'accountSessionsControllerEndOthers',
    ]);
    api.accountSessionsControllerList.and.returnValue(
      of([session('phone'), session('laptop', true)]) as never,
    );
    api.accountSessionsControllerEndOne.and.returnValue(of({ ended: 1 }) as never);
    api.accountSessionsControllerEndOthers.and.returnValue(of({ ended: 1 }) as never);
  });

  it('shows this browser first and offers to sign out only the others', () => {
    const { all } = build();
    expect(all('session').map((s) => s.textContent?.includes('This browser'))).toEqual([
      true,
      false,
    ]);
    expect(all('end-one')).toHaveSize(1);
  });

  it('signs one browser out and reads the list again', () => {
    const { all } = build();
    all('end-one')[0].click();
    expect(api.accountSessionsControllerEndOne).toHaveBeenCalledOnceWith('phone');
    expect(api.accountSessionsControllerList).toHaveBeenCalledTimes(2);
  });

  it('offers nothing to end when this is the only one', () => {
    api.accountSessionsControllerList.and.returnValue(of([session('laptop', true)]) as never);
    const { all } = build();
    expect(all('end-others')).toHaveSize(0);
    expect(all('end-one')).toHaveSize(0);
  });

  it('says the browser is still signed in when the call fails', () => {
    api.accountSessionsControllerEndOne.and.returnValue(throwError(() => ({ status: 500 })));
    const { fixture, all } = build();
    all('end-one')[0].click();
    fixture.detectChanges();
    expect(all('sessions-error')[0].textContent).toContain('still signed in');
  });
});
