import { Injectable } from '@angular/core';
import { Socket } from 'socket.io-client';
import { WorkspaceLine } from './workspace-line';

export interface TerminalRequest {
  readonly workspaceId: string;
  readonly terminal: string;
  readonly folder?: string;
  readonly opening?: { readonly do: 'install' | 'run'; readonly agent: string };
}

const SLICE = 32 * 1024;

/**
 * One terminal of a Workspace in one page. A program is started once and never
 * again by a reconnection.
 */
@Injectable()
export class WorkspaceTerminalService extends WorkspaceLine {
  protected readonly namespace = 'workspaces';
  private request: TerminalRequest | null = null;
  private size = { cols: 80, rows: 24 };
  private write: (text: string, done: () => void) => void = (_, done) => done();

  connect(
    request: TerminalRequest,
    size: { cols: number; rows: number },
    write: (text: string, done: () => void) => void,
  ): void {
    this.request = request;
    this.size = size;
    this.write = write;
    this.start(request.workspaceId);
  }

  send(text: string): void {
    if (!this.isLive()) return;
    for (let at = 0; at < text.length; at += SLICE) {
      this.socket!.emit('input', text.slice(at, at + SLICE));
    }
  }

  resize(cols: number, rows: number): void {
    this.size = { cols, rows };
    if (this.isLive()) this.socket!.emit('resize', this.size);
  }

  protected listen(socket: Socket): void {
    socket.on('data', (text: string, done?: () => void) => this.write(text, () => done?.()));
  }

  protected override opened(): void {
    super.opened();
    this.resize(this.size.cols, this.size.rows);
  }

  protected ask(wake: boolean): void {
    const { opening, ...request } = this.request!;
    this.socket?.emit('open', {
      ...request,
      ...this.size,
      wake,
      ...(opening && !this.wasOpen ? { opening } : {}),
    });
  }
}
