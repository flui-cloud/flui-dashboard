import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountService } from '../api/api/account.service';
import { PushStateDto } from '../api/model/pushStateDto';
import { rememberTold, toldHere } from '../utils/push-device';
import { AppInstallService } from './app-install.service';
import { AuthService } from './auth.service';
import { PushService } from './push.service';

const KEY = 'BAECAwQ';
const keyBytes = Uint8Array.from([4, 1, 2, 3, 4]);

describe('PushService', () => {
  let server: PushStateDto;
  let permission: NotificationPermission;
  let kept: ReturnType<typeof address> | null;
  let notices: { close: jasmine.Spy }[];
  let subscribe: jasmine.Spy;
  let hear: (event: { data: unknown }) => void;
  const user = signal<{ userId: string } | null>(null);
  const visiting = signal(false);
  const needsHomeScreen = signal(false);
  const goTo = jasmine.createSpy('goTo');
  const api = {
    pushControllerState: jasmine.createSpy(),
    pushControllerTurnOn: jasmine.createSpy(),
    pushControllerTurnOff: jasmine.createSpy(),
    pushControllerTest: jasmine.createSpy(),
  };

  const address = (key: Uint8Array) => ({
    options: { applicationServerKey: key.buffer },
    unsubscribe: jasmine.createSpy('unsubscribe').and.callFake(async () => {
      kept = null;
      return true;
    }),
    toJSON: () => ({ endpoint: 'https://push.test/a', keys: { p256dh: 'p', auth: 'a' } }),
  });
  const settle = () => new Promise((done) => setTimeout(done, 20));
  const start = async (userId = 'ada') => {
    const push = TestBed.inject(PushService);
    push.start();
    user.set({ userId });
    TestBed.tick();
    await settle();
    return push;
  };

  beforeEach(() => {
    localStorage.clear();
    server = {
      available: true,
      publicKey: KEY,
      browser: 's1',
      on: false,
      everything: false,
      names: true,
    };
    permission = 'granted';
    kept = null;
    notices = [];
    user.set(null);
    visiting.set(false);
    needsHomeScreen.set(false);
    goTo.calls.reset();
    Object.values(api).forEach((call) => call.calls.reset());
    api.pushControllerState.and.callFake(() => of(server));
    api.pushControllerTurnOn.and.returnValue(of(null));
    api.pushControllerTurnOff.and.callFake(() => {
      server = { ...server, on: false };
      return of(null);
    });
    subscribe = jasmine.createSpy('subscribe').and.callFake(async () => (kept = address(keyBytes)));
    spyOnProperty(Notification, 'permission').and.callFake(() => permission);
    spyOn(Notification, 'requestPermission').and.callFake(async () => permission);
    spyOn(navigator.serviceWorker, 'getRegistration').and.resolveTo({
      getNotifications: async () => notices,
      pushManager: { getSubscription: async () => kept, subscribe },
    } as unknown as ServiceWorkerRegistration);
    spyOn(navigator.serviceWorker, 'addEventListener').and.callFake(((_: string, l: never) => {
      hear = l;
    }) as never);
    TestBed.configureTestingModule({
      providers: [
        { provide: AccountService, useValue: api },
        { provide: Router, useValue: { navigateByUrl: goTo } },
        { provide: AppInstallService, useValue: { needsHomeScreen } },
        { provide: AuthService, useValue: { currentUser: user, holdsToken: () => visiting() } },
      ],
    });
  });

  afterEach(() => localStorage.clear());

  it('registers this browser once the person said yes', async () => {
    const push = await start();
    await push.turnOn(true);
    expect(subscribe).toHaveBeenCalledOnceWith({
      userVisibleOnly: true,
      applicationServerKey: keyBytes,
    });
    expect(api.pushControllerTurnOn).toHaveBeenCalledOnceWith({
      endpoint: 'https://push.test/a',
      p256dh: 'p',
      auth: 'a',
      everything: true,
      names: true,
    });
    expect(push.status()).toBe('on');
    expect(toldHere()).toEqual({ user: 'ada', browser: 's1', everything: true, names: true });
  });

  it('changes one choice without losing the other', async () => {
    server = { ...server, on: true, everything: true, names: false };
    const push = await start();
    await push.turnOn(false);
    expect(api.pushControllerTurnOn.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ everything: false, names: false }),
    );
    expect(toldHere()).toEqual(jasmine.objectContaining({ everything: false, names: false }));
  });

  it('is as it was when it is turned on again, for the same person only', async () => {
    const push = await start();
    await push.turnOn(true, false);
    await push.turnOff();
    await push.turnOn();
    expect(api.pushControllerTurnOn.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ everything: true, names: false }),
    );
    await push.turnOff();
    user.set({ userId: 'bob' });
    TestBed.tick();
    await settle();
    await push.turnOn();
    expect(api.pushControllerTurnOn.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ everything: false, names: true }),
    );
  });

  it('keeps names hidden after a new sign-in', async () => {
    rememberTold({ user: 'ada', browser: 'old', everything: false, names: false });
    await start();
    expect(api.pushControllerTurnOn.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ names: false }),
    );
  });

  it('leaves everything as it was when the person says no', async () => {
    permission = 'denied';
    const push = await start();
    await push.turnOn();
    expect(push.status()).toBe('blocked');
    expect(push.problem()).toBeNull();
    expect(api.pushControllerTurnOn).not.toHaveBeenCalled();
  });

  it('gives up an address made for another installation', async () => {
    const old = (kept = address(Uint8Array.from([4, 9, 9])));
    const push = await start();
    await push.turnOn();
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalled();
  });

  it('says what the server said about a browser it does not know', async () => {
    api.pushControllerTurnOn.and.returnValue(
      throwError(() => ({ status: 400, error: { message: 'Unknown service.' } })),
    );
    const push = await start();
    await push.turnOn();
    expect(push.problem()).toBe('Unknown service.');
    expect(push.status()).toBe('off');
    expect(toldHere()).toBeNull();
  });

  it('registers again when the same person signs in again', async () => {
    rememberTold({ user: 'ada', browser: 'older', everything: true });
    kept = address(keyBytes);
    await start();
    expect(api.pushControllerTurnOn).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({ everything: true }),
    );
    expect(toldHere()?.browser).toBe('s1');
  });

  it('stays off when it was turned off from another device', async () => {
    rememberTold({ user: 'ada', browser: 's1', everything: true });
    const address1 = (kept = address(keyBytes));
    await start();
    expect(api.pushControllerTurnOn).not.toHaveBeenCalled();
    expect(address1.unsubscribe).toHaveBeenCalled();
    expect(toldHere()).toBeNull();
  });

  it('gives the browser up when somebody else signs in, notices included', async () => {
    rememberTold({ user: 'ada', browser: 's0', everything: true });
    const adas = (kept = address(keyBytes));
    notices = [{ close: jasmine.createSpy('close') }];
    await start('bob');
    expect(adas.unsubscribe).toHaveBeenCalled();
    expect(notices[0].close).toHaveBeenCalled();
    expect(api.pushControllerTurnOn).not.toHaveBeenCalled();
    expect(toldHere()).toBeNull();
  });

  it('asks nothing of a person who never turned it on', async () => {
    await start();
    expect(api.pushControllerState).not.toHaveBeenCalled();
    expect(Notification.requestPermission).not.toHaveBeenCalled();
  });

  it('is not for a visit', async () => {
    visiting.set(true);
    expect((await start()).status()).toBe('none');
  });

  it('opens only the Inbox when a notice is pressed', async () => {
    await start();
    hear({ data: { open: '/inbox/open/1' } });
    hear({ data: { open: 'https://evil.test' } });
    hear({ data: { open: '/inboxes' } });
    hear({ data: null });
    expect(goTo.calls.allArgs()).toEqual([['/inbox/open/1']]);
  });
});
