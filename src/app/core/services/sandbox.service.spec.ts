import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from './app-config.service';
import {
  SandboxService,
  SandboxSession,
  formatCountdown,
  isSandboxRefusal,
  sandboxAreaForUrl,
  sandboxFailureMessage,
  sandboxRefusalCode,
} from './sandbox.service';

describe('formatCountdown', () => {
  it('shows hours while there are hours left', () => {
    expect(formatCountdown(86_399)).toBe('23:59:59');
    expect(formatCountdown(3_600)).toBe('01:00:00');
  });

  it('drops to minutes and seconds under the hour', () => {
    expect(formatCountdown(3_599)).toBe('59:59');
    expect(formatCountdown(61)).toBe('01:01');
    expect(formatCountdown(9)).toBe('00:09');
  });

  // An area lasts a week now, and 167:59:42 is a number somebody has to divide
  // before it means anything.
  it('counts in days once there are more than two of them', () => {
    expect(formatCountdown(7 * 86_400)).toBe('7 days');
    expect(formatCountdown(7 * 86_400 - 1)).toBe('6 days 23h');
    expect(formatCountdown(2 * 86_400)).toBe('2 days');
  });

  it('keeps the ticking clock for the last day, where the seconds are the point', () => {
    expect(formatCountdown(2 * 86_400 - 1)).toBe('47:59:59');
  });

  it('never renders a negative clock', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(-120)).toBe('00:00');
  });
});

describe('telling a refusal from a failure', () => {
  const refusal = (code: string) => ({ status: 403, error: { code } });

  it('recognises the route fence', () => {
    expect(isSandboxRefusal(refusal('SANDBOX_ROUTE_FORBIDDEN'))).toBe(true);
  });

  it('recognises the codes the single-code check used to miss', () => {
    expect(isSandboxRefusal(refusal('SANDBOX_STAND_IN'))).toBe(true);
    expect(isSandboxRefusal(refusal('SANDBOX_READ_ONLY'))).toBe(true);
    expect(isSandboxRefusal(refusal('SANDBOX_CLUSTER_NOT_OWNED'))).toBe(true);
  });

  it('covers a code the API has not shipped yet', () => {
    expect(isSandboxRefusal(refusal('SANDBOX_SOMETHING_NEW'))).toBe(true);
  });

  it('leaves an ordinary failure alone', () => {
    expect(isSandboxRefusal({ status: 500, error: { code: 'INTERNAL' } })).toBe(false);
    expect(isSandboxRefusal({ status: 403, error: 'Forbidden' })).toBe(false);
    expect(isSandboxRefusal(new Error('offline'))).toBe(false);
    expect(isSandboxRefusal(null)).toBe(false);
  });

  it('hands back the code so a caller can say which limit it was', () => {
    expect(sandboxRefusalCode(refusal('SANDBOX_STAND_IN'))).toBe('SANDBOX_STAND_IN');
    expect(sandboxRefusalCode({ error: { code: 42 } })).toBeNull();
  });

  it('puts nothing in the error slot for a refusal, and the fallback otherwise', () => {
    expect(sandboxFailureMessage(refusal('SANDBOX_STAND_IN'), 'broke')).toBeNull();
    expect(sandboxFailureMessage(new Error('offline'), 'broke')).toBe('broke');
  });
});

describe('the area a screen belongs to', () => {
  it('reads the area off the route', () => {
    expect(sandboxAreaForUrl('/infrastructure/keys')).toBe('keys');
    expect(sandboxAreaForUrl('/cluster/c-1/firewall')).toBe('firewall');
    expect(sandboxAreaForUrl('/cluster/c-1/pricing?from=home')).toBe('pricing');
    expect(sandboxAreaForUrl('/cluster/c-1/monitoring')).toBe('cluster');
    expect(sandboxAreaForUrl('/scaling/g-1/now')).toBe('scaling');
    expect(sandboxAreaForUrl('/infrastructure/domains/zones')).toBe('dns-zones');
    expect(sandboxAreaForUrl('/management/backup/policies')).toBe('backups');
  });

  it('lets the longer prefix win', () => {
    expect(sandboxAreaForUrl('/infrastructure/platform-components')).toBe('platform-config');
  });

  it('claims nothing it was not given', () => {
    expect(sandboxAreaForUrl('/dashboard')).toBeNull();
    expect(sandboxAreaForUrl('/applications/abc')).toBeNull();
  });
});

describe('probing for a guest session', () => {
  const API = 'https://api.example.test/api/v1/sandbox';
  const REMEMBERED_KEY = 'flui:sandbox';
  const session: SandboxSession = {
    hasArea: false,
    expiresAt: null,
    secondsRemaining: 0,
    ttlHours: 24,
    loginUrl: '/login',
  };

  let http: HttpTestingController;

  const build = (remembered: SandboxSession | null = null): SandboxService => {
    if (remembered) {
      sessionStorage.setItem(
        REMEMBERED_KEY,
        JSON.stringify({ session: remembered, areas: [], fence: [], visitorFence: [] }),
      );
    }
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.test' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(SandboxService);
  };

  beforeEach(() => sessionStorage.removeItem(REMEMBERED_KEY));
  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(REMEMBERED_KEY);
  });

  it('answers false for a 200 with no body and stays out of the sandbox', () => {
    const service = build();
    const answers: boolean[] = [];
    service.probe().subscribe((answer) => answers.push(answer));
    http.expectOne(`${API}/session`).flush(null);
    expect(answers).toEqual([false]);
    expect(service.inSandbox()).toBeFalse();
    expect(service.session()).toBeNull();
    expect(service.visitor()).toBeFalse();
    expect(service.secondsRemaining()).toBe(0);
  });

  it('drops a remembered guest session when the answer is a 200 with no body', async () => {
    const service = build(session);
    expect(service.inSandbox()).toBeTrue();
    service.probe().subscribe();
    http.expectOne(`${API}/session`).flush(null);
    expect(service.inSandbox()).toBeFalse();
    expect(sessionStorage.getItem(REMEMBERED_KEY)).toBeNull();
    expect(await service.whenKnown(10)).toBeFalse();
  });

  it('answers true and adopts the session when the API sends one', () => {
    const service = build();
    const answers: boolean[] = [];
    service.probe().subscribe((answer) => answers.push(answer));
    http.expectOne(`${API}/session`).flush(session);
    http.expectOne(`${API}/limits`).flush({ areas: [] });
    expect(answers).toEqual([true]);
    expect(service.inSandbox()).toBeTrue();
  });

  it('holds a visitor to the reads listed for visitors, not to a guest\u2019s', () => {
    const limits = {
      areas: [],
      allowed: [{ routes: ['GET /platform/updates', 'POST /auth/api-keys'], visitor: true }],
      visitorReads: ['/backups/platform/readiness'],
    };
    const service = build();
    service.probe().subscribe();
    http.expectOne(`${API}/session`).flush({ ...session, visitor: true });
    http.expectOne(`${API}/limits`).flush(limits);
    expect(service.allows('GET', '/backups/platform/readiness')).toBeTrue();
    expect(service.allows('GET', '/platform/updates')).toBeFalse();
    expect(service.allows('POST', '/applications')).toBeTrue();
    expect(service.needsSignIn('POST', '/applications')).toBeTrue();
    expect(service.needsSignIn('POST', '/auth/api-keys')).toBeFalse();
  });
});

describe('what a visitor and a signed-in guest each get', () => {
  const API = 'https://api.example.test/api/v1/sandbox';
  const areas = [
    {
      key: 'cluster',
      area: 'The cluster you are on',
      level: 'read-only',
      why: 'Visitor reason.',
      guestLevel: 'not-in-trial',
      guestWhy: 'Guest reason.',
    },
    { key: 'topology', area: 'Topology', level: 'stand-in', why: 'Example.', guestLevel: 'full' },
    { key: 'catalog', area: 'Catalog', level: 'full', why: 'Yours.' },
  ];

  const build = (session: Partial<SandboxSession>): SandboxService => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.test' } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(SandboxService);
    service.probe().subscribe();
    http.expectOne(`${API}/session`).flush({
      hasArea: false,
      expiresAt: null,
      secondsRemaining: 0,
      ttlHours: 24,
      loginUrl: '/login',
      ...session,
    });
    http.expectOne(`${API}/limits`).flush({ areas });
    return service;
  };

  afterEach(() => sessionStorage.removeItem('flui:sandbox'));

  it('gives a visitor the visitor\u2019s level and reason', () => {
    const service = build({ visitor: true });
    expect(service.guest()).toBeFalse();
    expect(service.levelOf('cluster')).toBe('read-only');
    expect(service.whyFor('cluster')).toBe('Visitor reason.');
    expect(service.notInTrialAt('/cluster/c1/overview')).toBeNull();
  });

  it('tells a signed-in guest the cluster is not in the trial, and opens their own map', () => {
    const service = build({ visitor: false });
    expect(service.guest()).toBeTrue();
    expect(service.levelOf('cluster')).toBe('not-in-trial');
    expect(service.whyFor('cluster')).toBe('Guest reason.');
    expect(service.notInTrialAt('/cluster/c1/nodes')).toBe('cluster');
    expect(service.levelOf('topology')).toBe('full');
    expect(service.notInTrialAt('/topology')).toBeNull();
    expect(service.notInTrialAt('/apps/catalog')).toBeNull();
  });

  it('knows a trial is over only once its grace has passed', () => {
    const ended = {
      state: 'ended' as const,
      cohort: 'standard' as const,
      days: 30,
      startedAt: '2026-10-01T00:00:00Z',
      endsAt: '2026-10-31T00:00:00Z',
      daysLeft: 0,
    };
    expect(
      build({ trial: { ...ended, graceEndsAt: '2026-11-14T00:00:00Z' } }).trialOver(),
    ).toBeTrue();
    TestBed.resetTestingModule();
    expect(
      build({ trial: { ...ended, graceEndsAt: '2999-01-01T00:00:00Z' } }).trialOver(),
    ).toBeFalse();
  });
});
