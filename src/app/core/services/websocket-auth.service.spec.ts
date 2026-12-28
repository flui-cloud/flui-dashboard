import {
  TestBed,
  discardPeriodicTasks,
  fakeAsync,
  flushMicrotasks,
  tick,
} from '@angular/core/testing';
import { Socket } from 'socket.io-client';
import { AuthService, SignInState } from './auth.service';
import { AppConfigService } from './app-config.service';
import { LocalAuthService } from './local-auth.service';
import { OidcAuthService } from './oidc-auth.service';
import { SessionOverService } from './session-over.service';
import { WebSocketAuthService } from './websocket-auth.service';

type Handler = (arg?: unknown) => unknown;

class FakeSocket {
  connected = false;
  active = false;
  auth: unknown;
  connects = 0;
  disconnects = 0;
  private readonly handlers = new Map<string, Set<Handler>>();
  on(event: string, handler: Handler) {
    this.handlers.set(event, (this.handlers.get(event) ?? new Set()).add(handler));
  }
  off(event: string, handler: Handler) {
    this.handlers.get(event)?.delete(handler);
  }
  fire(event: string, arg?: unknown) {
    this.handlers.get(event)?.forEach((h) => h(arg));
  }
  connect() {
    this.connects++;
  }
  disconnect() {
    this.disconnects++;
  }
}

describe('WebSocketAuthService with a session kept by the API', () => {
  let socket: FakeSocket;
  let confirmed: SignInState;
  let asked: number;
  let service: WebSocketAuthService;

  beforeEach(() => {
    socket = new FakeSocket();
    confirmed = 'in';
    asked = 0;
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { getToken: () => null } },
        { provide: AppConfigService, useValue: { authMode: 'oidc' } },
        { provide: LocalAuthService, useValue: {} },
        { provide: OidcAuthService, useValue: {} },
        {
          provide: SessionOverService,
          useValue: {
            confirm: async () => {
              asked++;
              return confirmed;
            },
          },
        },
      ],
    });
    service = TestBed.inject(WebSocketAuthService);
  });

  const attach = (options?: { reopen: boolean }) =>
    service.attach(socket as unknown as Socket, options);

  it('sends no token, only the cookie', () => {
    expect(service.authOptions()).toEqual({ auth: { token: '' }, withCredentials: true });
  });

  it('opens again after the API closed it', fakeAsync(() => {
    attach();
    socket.fire('disconnect', 'io server disconnect');
    tick(1000);
    expect(socket.connects).toBe(1);
  }));

  it('leaves a lost network to the library', fakeAsync(() => {
    attach();
    socket.active = true;
    socket.fire('disconnect', 'transport close');
    socket.fire('connect_error', new Error('xhr poll error'));
    tick(60_000);
    expect(socket.connects).toBe(0);
    expect(asked).toBe(0);
  }));

  it('waits longer each time it is refused while the person is still signed in', fakeAsync(() => {
    attach();
    for (const wait of [1000, 2000, 4000]) {
      const before = socket.connects;
      socket.fire('connect_error', new Error('The sign-in service does not answer'));
      flushMicrotasks();
      tick(wait - 1);
      expect(socket.connects).toBe(before);
      tick(1);
      expect(socket.connects).toBe(before + 1);
    }
  }));

  it('stops when the session is over', fakeAsync(() => {
    confirmed = 'out';
    attach();
    socket.fire('connect_error', new Error('Session ended'));
    flushMicrotasks();
    tick(60_000);
    expect(asked).toBe(1);
    expect(socket.connects).toBe(0);
  }));

  it('does not open again a socket its owner closed', fakeAsync(() => {
    attach();
    socket.fire('disconnect', 'io server disconnect');
    service.close(socket as unknown as Socket);
    tick(60_000);
    expect(socket.disconnects).toBe(1);
    expect(socket.connects).toBe(0);
    discardPeriodicTasks();
  }));

  it('never reopens a connection that means nothing once interrupted', fakeAsync(() => {
    attach({ reopen: false });
    socket.fire('disconnect', 'io server disconnect');
    tick(60_000);
    expect(socket.connects).toBe(0);
  }));
});
