import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../../../core/services/app-config.service';
import { AuthService } from '../../../core/services/auth.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { NetworkLiveService } from './network-live.service';

const MINUTE = 60_000;
const START = '/api/v1/infrastructure/network-speed/live';
const RENEW = `${START}/renew`;

describe('NetworkLiveService', () => {
  let live: NetworkLiveService;
  let http: HttpTestingController;
  let streams: AbortSignal[];
  let began: number;
  let readOnly = false;
  let manages = true;
  let seen: DocumentVisibilityState;

  const settle = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };

  /** What the API answers now, ten minutes from the click. */
  const state = () => {
    const turnEnd = began + (Math.floor((Date.now() - began) / MINUTE) + 1) * MINUTE;
    const until = began + 10 * MINUTE;
    const over = Date.now() >= until;
    return {
      until: over ? null : new Date(until).toISOString(),
      leftMs: over ? 0 : until - Date.now(),
      askAgainInMs: over || turnEnd >= until ? null : turnEnd - Date.now(),
      notMeasuring: [],
    };
  };

  const answer = async (url: string) => {
    http.expectOne(url).flush(state());
    await settle();
  };

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-12-30T20:00:00Z'));
    began = Date.now();
    streams = [];
    readOnly = false;
    manages = true;
    seen = 'visible';
    spyOnProperty(document, 'visibilityState').and.callFake(() => seen);
    spyOn(window, 'fetch').and.callFake((_url, init) => {
      streams.push(init!.signal!);
      return new Promise(() => undefined);
    });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        NetworkLiveService,
        { provide: AppConfigService, useValue: { apiBaseUrl: '' } },
        { provide: AuthService, useValue: { getToken: () => null } },
        { provide: SandboxService, useValue: { inSandbox: () => false } },
        {
          provide: PermissionService,
          useValue: { isSectionReadOnly: () => readOnly, can: () => manages },
        },
      ],
    });
    live = TestBed.inject(NetworkLiveService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    live.stop();
    http.verify();
    jasmine.clock().uninstall();
  });

  it('asks for a turn a minute, and for none after ten minutes', async () => {
    void live.start(null);
    await answer(START);
    for (let turn = 1; turn < 10; turn++) {
      jasmine.clock().tick(MINUTE + 400);
      await answer(RENEW);
    }
    jasmine.clock().tick(60 * MINUTE);
    await settle();
    http.expectNone(RENEW);
    http.expectNone(START);
    expect(live.phase()).not.toBe('failed');
  });

  it('stops when the page stays hidden, and goes on when it is seen again', async () => {
    void live.start(null);
    await answer(START);
    live.visibility(false);
    jasmine.clock().tick(31_000);
    expect(streams[0].aborted).toBeTrue();
    jasmine.clock().tick(3 * MINUTE);
    http.expectNone(RENEW);
    live.visibility(true);
    await answer(RENEW);
    expect(streams).toHaveSize(2);
  });

  it('waits for a click when it is seen again after the ten minutes', async () => {
    void live.start(null);
    await answer(START);
    live.visibility(false);
    jasmine.clock().tick(12 * MINUTE);
    live.visibility(true);
    await settle();
    expect(live.phase()).toBe('paused');
  });

  it('does not mind a tab left for a moment', async () => {
    void live.start(null);
    await answer(START);
    live.visibility(false);
    jasmine.clock().tick(10_000);
    live.visibility(true);
    jasmine.clock().tick(25_000);
    expect(streams[0].aborted).toBeFalse();
  });

  it('asks for nothing once the page is left', async () => {
    void live.start(null);
    await answer(START);
    live.stop();
    expect(streams[0].aborted).toBeTrue();
    jasmine.clock().tick(5 * MINUTE);
    http.expectNone(RENEW);
  });

  it('stops when it was opened in the background and never seen', async () => {
    seen = 'hidden';
    void live.start(null);
    await answer(START);
    jasmine.clock().tick(31_000);
    expect(streams[0].aborted).toBeTrue();
    jasmine.clock().tick(5 * MINUTE);
    http.expectNone(RENEW);
  });

  it('is not brought back by an answer that arrives after it stopped', async () => {
    void live.start(null);
    await answer(START);
    jasmine.clock().tick(50_000);
    live.visibility(false);
    jasmine.clock().tick(10_400);
    const late = http.expectOne(RENEW);
    jasmine.clock().tick(25_000);
    late.flush(state());
    await settle();
    expect(streams).toHaveSize(1);
    jasmine.clock().tick(5 * MINUTE);
    http.expectNone(RENEW);
  });

  it('starts nothing after the page is gone', async () => {
    live.ngOnDestroy();
    await live.start(null);
    http.expectNone(START);
    expect(live.phase()).toBe('off');
  });

  it('asks once a turn on a computer whose clock is wrong', async () => {
    void live.start(null);
    const { leftMs, askAgainInMs } = state();
    jasmine.clock().mockDate(new Date('2026-12-30T21:30:00Z'));
    http.expectOne(START).flush({ until: 'x', leftMs, askAgainInMs, notMeasuring: [] });
    await settle();
    jasmine.clock().tick(MINUTE - 1_000);
    http.expectNone(RENEW);
    expect(live.phase()).toBe('starting');
  });

  it('shows who may not measure what somebody else is measuring', async () => {
    manages = false;
    await live.start(null, state());
    expect(streams).toHaveSize(1);
    jasmine.clock().tick(3 * MINUTE);
    http.expectNone(START);
    http.expectNone(RENEW);
  });

  it('starts nothing for who may only read', async () => {
    readOnly = true;
    await live.start(null);
    http.expectNone(START);
    expect(live.phase()).toBe('off');
  });
});
