import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { WorkspacesService } from '../../core/api/api/workspaces.service';
import { AppConfigService } from '../../core/services/app-config.service';
import { WebSocketAuthService } from '../../core/services/websocket-auth.service';
import { OPEN_SOCKET, WorkspaceTerminalService } from './workspace-terminal.service';

class FakeSocket {
  connected = false;
  readonly sent: [string, unknown][] = [];
  private readonly heard = new Map<string, (...args: unknown[]) => void>();
  on(event: string, said: (...args: unknown[]) => void): void {
    this.heard.set(event, said);
  }
  emit(event: string, data: unknown): void {
    this.sent.push([event, data]);
  }
  connect(): void {
    this.connected = true;
    this.hear('connect');
  }
  hear(event: string, ...args: unknown[]): void {
    this.heard.get(event)?.(...args);
  }
  fall(): void {
    this.connected = false;
    this.hear('disconnect', 'transport close');
  }
  asked(event: string): unknown[] {
    return this.sent.filter(([name]) => name === event).map(([, data]) => data);
  }
}

describe('WorkspaceTerminalService', () => {
  let socket: FakeSocket;
  let status: string;
  let service: WorkspaceTerminalService;
  const settled = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    socket = new FakeSocket();
    status = 'running';
    TestBed.configureTestingModule({
      providers: [
        WorkspaceTerminalService,
        { provide: OPEN_SOCKET, useValue: () => socket },
        { provide: AppConfigService, useValue: { wsUrl: 'http://x' } },
        {
          provide: WebSocketAuthService,
          useValue: { authOptions: () => ({}), attach: () => undefined, close: () => undefined },
        },
        {
          provide: WorkspacesService,
          useValue: { workspacesControllerOne: () => of({ status, reason: null }) },
        },
      ],
    });
    service = TestBed.inject(WorkspaceTerminalService);
    service.connect(
      { workspaceId: 'w', terminal: 'claude', opening: { do: 'run', agent: 'claude' } },
      { cols: 80, rows: 24 },
      (_, done) => done(),
    );
  });

  const open = () => {
    socket.connect();
    socket.hear('state', { status: 'starting', reason: null });
    socket.hear('state', { status: 'running', reason: null });
    socket.hear('opened', { terminal: 'claude' });
  };

  it('asks once, says that it is starting, then lets the person type', () => {
    socket.connect();
    expect(socket.asked('open')).toEqual([
      jasmine.objectContaining({ workspaceId: 'w', opening: { do: 'run', agent: 'claude' } }),
    ]);
    service.send('early');
    socket.hear('state', { status: 'starting', reason: null });
    expect(service.phase()).toBe('starting');
    socket.hear('opened', {});
    service.send('ls');
    expect(socket.asked('input')).toEqual(['ls']);
  });

  it('starts its program once, and keeps nothing typed while away', async () => {
    open();
    socket.fall();
    expect(service.phase()).toBe('away');
    service.send('lost');
    socket.connect();
    await settled();
    expect(socket.asked('open').length).toBe(2);
    expect(socket.asked('open')[1]).not.toEqual(
      jasmine.objectContaining({ opening: jasmine.anything() }),
    );
    socket.hear('opened', {});
    expect(socket.asked('input')).toEqual([]);
  });

  it('leaves off a Workspace that went off meanwhile, until somebody asks', async () => {
    open();
    socket.fall();
    status = 'stopped';
    socket.connect();
    await settled();
    expect(service.phase()).toBe('off');
    expect(socket.asked('open').length).toBe(1);
    service.openAgain();
    expect(socket.asked('open').length).toBe(2);
  });

  it('tells a terminal that ended from a Workspace that went off', async () => {
    open();
    socket.hear('ended');
    await settled();
    expect(service.phase()).toBe('ended');
    service.openAgain();
    socket.hear('opened', {});
    status = 'stopping';
    socket.hear('ended');
    await settled();
    expect(service.phase()).toBe('off');
  });

  it('stays refused, with the words of the server, whatever the connection does', () => {
    socket.connect();
    socket.hear('refused', { code: null, message: 'Not yours.' });
    socket.fall();
    socket.connect();
    expect(service.phase()).toBe('refused');
    expect(service.refusal()).toBe('Not yours.');
    expect(socket.asked('open').length).toBe(1);
  });

  it('knows when signing in again is what it takes', () => {
    socket.connect();
    socket.hear('refused', { code: 'SIGN_IN_AGAIN', message: 'Sign in again.' });
    expect(service.signInAgain()).toBeTrue();
    socket.hear('refused', { code: null, message: 'Not yours.' });
    expect(service.signInAgain()).toBeFalse();
  });

  it('sends a long text in pieces the server takes', () => {
    open();
    service.send('x'.repeat(100_000));
    const pieces = socket.asked('input') as string[];
    expect(pieces.join('').length).toBe(100_000);
    expect(Math.max(...pieces.map((p) => p.length))).toBeLessThanOrEqual(64 * 1024);
  });
});
