import { Injectable, InjectionToken, OnDestroy, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { WorkspacesService } from '../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../core/api/model/workspaceDto';
import { AppConfigService } from '../../core/services/app-config.service';
import { WebSocketAuthService } from '../../core/services/websocket-auth.service';

export type LinePhase =
  | 'joining'
  | 'starting'
  | 'open'
  /** The connection fell and is being tried again. */
  | 'away'
  /** What was on the other side is over. */
  | 'ended'
  /** The Workspace is not on, and only a person turns it on again. */
  | 'off'
  | 'refused';

export const OPEN_SOCKET = new InjectionToken<typeof io>('How a connection is opened', {
  providedIn: 'root',
  factory: () => io,
});

/**
 * The connection of one page to what runs in a Workspace. Nothing said while it
 * is down is kept for later, and a Workspace that went off meanwhile stays off.
 */
@Injectable()
export abstract class WorkspaceLine implements OnDestroy {
  private readonly config = inject(AppConfigService);
  private readonly auth = inject(WebSocketAuthService);
  private readonly api = inject(WorkspacesService);
  private readonly openSocket = inject(OPEN_SOCKET);

  protected socket: Socket | null = null;
  protected wasOpen = false;
  private workspaceId = '';
  private asking = false;
  /** A person asked, and nothing was sent for it yet. */
  private wanted = false;

  protected abstract readonly namespace: string;

  readonly phase = signal<LinePhase>('joining');
  readonly refusal = signal<string | null>(null);
  /** This browser holds a sign-in from before the dashboard had its own. */
  readonly signInAgain = signal(false);
  readonly reason = signal<WorkspaceDto.ReasonEnum | null>(null);

  /** `wake` only for a person: nothing else turns on a Workspace that is off. */
  protected abstract ask(wake: boolean): void;
  protected abstract listen(socket: Socket): void;
  protected opened(): void {
    this.wasOpen = true;
    this.phase.set('open');
  }

  protected looked(): void {
    // A terminal looks the same whether somebody is there or not.
  }

  private readonly onSeen = () => {
    this.looked();
    if (document.hidden || this.phase() !== 'away' || !this.socket?.connected) return;
    void this.comeBack();
  };

  protected start(workspaceId: string): void {
    this.close();
    this.workspaceId = workspaceId;
    this.wasOpen = false;
    this.wanted = true;
    this.phase.set('joining');
    this.refusal.set(null);
    this.reason.set(null);

    const socket = this.openSocket(`${this.config.wsUrl}/${this.namespace}`, {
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
      if (this.phase() === 'joining') this.join();
      else if (this.phase() === 'away' && !this.wasOpen) this.join();
      else this.onSeen();
    });
    socket.on('state', ({ status, reason }: Pick<WorkspaceDto, 'status' | 'reason'>) => {
      this.reason.set(reason ?? null);
      if (status === 'starting') this.phase.set('starting');
      else if (status !== 'running') this.phase.set('off');
    });
    socket.on('opened', () => this.opened());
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
    this.listen(socket);
  }

  /** Asked by a person: turns the Workspace on if it has to. */
  openAgain(): void {
    if (!this.socket) return;
    this.refusal.set(null);
    this.wanted = true;
    this.phase.set('joining');
    if (this.socket.connected) this.join();
    else this.socket.connect();
  }

  close(): void {
    document.removeEventListener('visibilitychange', this.onSeen);
    this.auth.close(this.socket);
    this.socket = null;
  }

  ngOnDestroy(): void {
    this.close();
  }

  protected isLive(): boolean {
    return this.phase() === 'open' && !!this.socket?.connected;
  }

  protected join(): void {
    const { wanted } = this;
    this.wanted = false;
    this.phase.set('joining');
    this.ask(wanted);
  }

  protected async settle(): Promise<void> {
    this.phase.set('ended');
    if ((await this.isOn()) === false && this.phase() === 'ended') this.phase.set('off');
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

  private async isOn(): Promise<boolean | null> {
    try {
      const now = await firstValueFrom(this.api.workspacesControllerOne(this.workspaceId));
      this.reason.set(now.reason ?? null);
      return ['running', 'starting'].includes(now.status);
    } catch {
      return null;
    }
  }
}
