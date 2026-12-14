import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  INVITE_KEY,
  TrialInvitationService,
  pendingInvitation,
  stashInvitation,
} from './trial-invitation.service';
import { SandboxService } from './sandbox.service';
import { AppConfigService } from './app-config.service';
import { ToastService } from '../../shared/services/toast.service';

const REDEEM = 'http://api/api/v1/sandbox/trials/invitations/redeem';
const CODE = 'A'.repeat(32);

describe('TrialInvitationService', () => {
  let http: HttpTestingController;
  let toast: jasmine.SpyObj<ToastService>;
  let refresh: jasmine.Spy;

  const build = () => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', [
      'showInfo',
      'showSuccess',
      'showWarning',
    ]);
    refresh = jasmine.createSpy('refresh');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: AppConfigService, useValue: { apiBaseUrl: 'http://api' } },
        { provide: SandboxService, useValue: { session: signal(null), refresh } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(TrialInvitationService);
  };

  beforeEach(() => localStorage.removeItem(INVITE_KEY));
  afterEach(() => {
    http?.verify();
    localStorage.removeItem(INVITE_KEY);
  });

  it('keeps the code from the link for a month, and nothing empty', () => {
    stashInvitation('  ');
    expect(pendingInvitation()).toBeNull();
    stashInvitation(CODE, 1_000);
    expect(pendingInvitation(1_000 + 29 * 86_400_000)).toBe(CODE);
    expect(pendingInvitation(1_000 + 31 * 86_400_000)).toBeNull();
    expect(localStorage.getItem(INVITE_KEY)).toBeNull();
  });

  it('takes up the invitation for a signed-in account and forgets the code', async () => {
    const service = build();
    stashInvitation(CODE);
    const done = service.settle(false);
    const req = http.expectOne(REDEEM);
    expect(req.request.body).toEqual({ code: CODE });
    req.flush({ state: 'waiting', days: 30 });
    await done;
    expect(pendingInvitation()).toBeNull();
    expect(toast.showSuccess).toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
  });

  it('tells a visitor to sign in, once, and keeps the code', async () => {
    const service = build();
    stashInvitation(CODE);
    await service.settle(true);
    await service.settle(true);
    http.expectNone(REDEEM);
    expect(toast.showInfo).toHaveBeenCalledTimes(1);
    expect(pendingInvitation()).toBe(CODE);
  });

  it('forgets a code the API will never take, and says why', async () => {
    const service = build();
    stashInvitation(CODE);
    const done = service.settle(false);
    http
      .expectOne(REDEEM)
      .flush(
        { code: 'TRIAL_INVITATION_USED', message: 'Already tied to another account.' },
        { status: 410, statusText: 'Gone' },
      );
    await done;
    expect(pendingInvitation()).toBeNull();
    expect(toast.showWarning).toHaveBeenCalledWith('Already tied to another account.');
  });

  it('keeps the code when the API could not answer, to try again later', async () => {
    const service = build();
    stashInvitation(CODE);
    const done = service.settle(false);
    http.expectOne(REDEEM).flush('down', { status: 503, statusText: 'Unavailable' });
    await done;
    expect(pendingInvitation()).toBe(CODE);
    expect(toast.showWarning).not.toHaveBeenCalled();
  });
});
