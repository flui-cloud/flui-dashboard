import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../../../core/services/app-config.service';
import { NetworkSpeedTestService } from './network-speed-test.service';
import { SpeedTest, SpeedTests } from './network-speed.models';

const URL = '/api/v1/infrastructure/network-speed/tests';
const running = { link: 'a_b', forth: 12, back: null } as SpeedTest;
const none: SpeedTests = { running: null, last: [], leftToday: 20, waitMs: 0 };

describe('NetworkSpeedTestService', () => {
  let tests: NetworkSpeedTestService;
  let http: HttpTestingController;

  const settle = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  const read = async (answer: SpeedTests) => {
    http.expectOne({ method: 'GET', url: URL }).flush(answer);
    await settle();
  };

  beforeEach(() => {
    jasmine.clock().install();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        NetworkSpeedTestService,
        { provide: AppConfigService, useValue: { apiBaseUrl: '' } },
      ],
    });
    tests = TestBed.inject(NetworkSpeedTestService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    jasmine.clock().uninstall();
  });

  it('moves nothing until it is asked to', async () => {
    void tests.show(null);
    await read(none);
    jasmine.clock().tick(10 * 60_000);
    http.expectNone(URL);
    expect(tests.busy()).toBeFalse();
  });

  it('follows the test to its end, then stops looking', async () => {
    void tests.show(null);
    await read(none);
    void tests.start('a_b');
    expect(tests.busy()).toBeTrue();
    void tests.start('a_b');
    http.expectOne({ method: 'POST', url: URL }).flush(running);
    await settle();
    await read({ ...none, running });
    jasmine.clock().tick(1_000);
    await read({ ...none, last: [{ ...running, back: 9, endedAt: 'now' }] });
    expect(tests.busy()).toBeFalse();
    jasmine.clock().tick(10 * 60_000);
    http.expectNone(URL);
  });

  it('goes on looking when one answer is lost', async () => {
    void tests.show(null);
    await read({ ...none, running });
    jasmine.clock().tick(1_000);
    http.expectOne(URL).error(new ProgressEvent('error'));
    await settle();
    jasmine.clock().tick(1_000);
    await read(none);
    expect(tests.busy()).toBeFalse();
  });

  it('says why the API refused', async () => {
    void tests.show(null);
    await read(none);
    void tests.start('a_b');
    http
      .expectOne({ method: 'POST', url: URL })
      .flush({ message: 'Wait 40 seconds' }, { status: 429, statusText: 'Too Many Requests' });
    await settle();
    await read({ ...none, waitMs: 40_000 });
    expect(tests.refused()).toBe('Wait 40 seconds');
    expect(tests.rests()).toBeTrue();
    jasmine.clock().tick(40_000);
    await read(none);
    expect(tests.rests()).toBeFalse();
  });

  it('looks at nothing once the page is left', async () => {
    void tests.show(null);
    await read({ ...none, running });
    tests.ngOnDestroy();
    jasmine.clock().tick(5_000);
    http.expectNone(URL);
    expect(tests.tests()?.running).toBeTruthy();
  });
});
