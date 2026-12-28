import { Injectable, InjectionToken, OnDestroy, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { WorkspacesService } from '../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../core/api/model/workspaceDto';
import { AppConfigService } from '../../core/services/app-config.service';
import { WebSocketAuthService } from '../../core/services/websocket-auth.service';

export interface TerminalRequest {
  readonly workspaceId: string;
  readonly terminal: string;
  readonly folder?: string;
  readonly opening?: { readonly do: 'install' | 'run'; readonly agent: string };
}

export type TerminalPhase =
  | 'joining'
  | 'starting'
  | 'open'
  /** The connection fell and is being tried again. */
  | 'away'
  /** What ran in this terminal is over. */
  | 'ended'
  /** The Workspace is not on, and only a person turns it on again. */
  | 'off'
  | 'refused';

const SLICE = 32 * 1024;

export const OPEN_SOCKET = new InjectionToken<typeof io>('How a connection is opened', {
  providedIn: 'root',
  factory: () => io,
});

/**
 * One terminal of a Workspace in one page. Nothing typed while the connection
 * is down is kept for later, a program is started once and never again by a
 * reconnection, and a Workspace that went off meanwhile stays off.
 */
@Injectable()
export class WorkspaceTerminalService implements OnDestroy {
  private readonly config = inject(AppConfigService);
  private readonly auth = inject(WebSocketAuthService);
  private readonly api = inject(WorkspacesService);
  private readonly openSocket = inject(OPEN_SOCKET);

  private socket: Socket | null = null;
  private request: TerminalRequest | null = null;
  private size = { cols: 80, rows: 24 };
  private write: (text: string, done: () => void) => void = (_, done) => done();
  private wasOpen = false;
  private asking = false;

  readonly phase = signal<TerminalPhase>('joining');
  readonly refusal = signal<string | null>(null);
  /** This browser holds a sign-in from before the dashboard had its own. */
  readonly signInAgain = signal(false);
  readonly reason = signal<WorkspaceDto.ReasonEnum | null>(null);

  private readonly onSeen = () => {
    if (document.hidden || this.phase() !== 'away' || !this.socket?.connected) return;
    void this.comeBack();
  };

  connect(
    request: TerminalRequest,
    size: { cols: number; rows: number },
    write: (text: string, done: () => void) => void,
  ): void {
    this.close();
    this.request = request;
    this.size = size;
    this.write = write;
    this.wasOpen = false;
    this.phase.set('joining');
    this.refusal.set(null);
    this.reason.set(null);

    const socket = this.openSocket(`${this.config.wsUrl}/workspaces`, {
      ...this.auth.authOptions(),
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
      forceNew: true,
    });
    this.socket = socket;
    this.auth.attach(socket);
    document.addEventListener('visibilitychange', this.onSeen);

    socket.on('connect', () => {
      if (this.phase() === 'joining') this.ask();
      else if (this.phase() === 'away' && !this.wasOpen) this.join();
      else this.onSeen();
    });
    socket.on('state', ({ status, reason }: Pick<WorkspaceDto, 'status' | 'reason'>) => {
      this.reason.set(reason ?? null);
      if (status === 'starting') this.phase.set('starting');
      else if (status !== 'running') this.phase.set('off');
    });
    socket.on('opened', () => {
      this.wasOpen = true;
      this.phase.set('open');
      this.resize(this.size.cols, this.size.rows);
    });
    socket.on('data', (text: string, done?: () => void) => this.write(text, () => done?.()));
    socket.on('ended', () => void this.settle());
    socket.on('refused', ({ code, message }: { code: string | null; message: string }) => {
      this.refusal.set(message);
      this.signInAgain.set(code === 'SIGN_IN_AGAIN');
      this.phase.set('refused');
    });
    socket.on('connect_error', () => {
      if (this.phase() === 'joining') this.phase.set('away');
    });
    socket.on('disconnect', () => {
      if (['open', 'starting', 'joining'].includes(this.phase())) this.phase.set('away');
    });
  }

  /** Asked by a person: turns the Workspace on if it has to. */
  openAgain(): void {
    if (!this.socket) return;
    this.refusal.set(null);
    this.phase.set('joining');
    if (this.socket.connected) this.ask();
    else this.socket.connect();
  }

  send(text: string): void {
    if (this.phase() !== 'open' || !this.socket?.connected) return;
    for (let at = 0; at < text.length; at += SLICE) {
      this.socket.emit('input', text.slice(at, at + SLICE));
    }
  }

  resize(cols: number, rows: number): void {
    this.size = { cols, rows };
    if (this.phase() !== 'open' || !this.socket?.connected) return;
    this.socket.emit('resize', this.size);
  }

  close(): void {
    document.removeEventListener('visibilitychange', this.onSeen);
    this.auth.close(this.socket);
    this.socket = null;
  }

  ngOnDestroy(): void {
    this.close();
  }

  private ask(): void {
    const { opening, ...request } = this.request!;
    this.socket?.emit('open', {
      ...request,
      ...this.size,
      ...(opening && !this.wasOpen ? { opening } : {}),
    });
  }

  private async comeBack(): Promise<void> {
    if (this.asking) return;
    this.asking = true;
    const on = await this.isOn();
    this.asking = false;
    if (this.phase() !== 'away' || !this.socket?.connected) return;
    if (on === false) {
      this.phase.set('off');
      return;
    }
    this.join();
  }

  private join(): void {
    this.phase.set('joining');
    this.ask();
  }

  private async settle(): Promise<void> {
    this.phase.set('ended');
    if ((await this.isOn()) === false && this.phase() === 'ended') this.phase.set('off');
  }

  private async isOn(): Promise<boolean | null> {
    try {
      const now = await firstValueFrom(this.api.workspacesControllerOne(this.request!.workspaceId));
      this.reason.set(now.reason ?? null);
      return ['running', 'starting'].includes(now.status);
    } catch {
      return null;
    }
  }
}
