import { Injectable, signal } from '@angular/core';
import { Socket } from 'socket.io-client';
import { newId } from '../../core/utils/new-id';
import {
  AgentName,
  Answers,
  ChatEvent,
  NO_CHAT,
  You,
  withEvents,
} from '../model/agent-chat.models';
import { WorkspaceLine } from './workspace-line';

export interface ChatRequest {
  readonly workspaceId: string;
  /** Made by the page that begins the conversation. */
  readonly chat: string;
  readonly agent: AgentName | null;
  readonly folder: string;
}

const AGAIN_MS = 1_000;
const TRIES = 3;
const LEFT_BEHIND = ['ready', 'missing', 'lost'];

/**
 * One conversation with an agent in one page. It lives in the Workspace: this
 * asks for what it missed, and what is written goes there only while connected.
 */
@Injectable()
export class AgentChatService extends WorkspaceLine {
  protected readonly namespace = 'workspace-chats';
  private request: ChatRequest | null = null;
  private tries = 0;
  private again: ReturnType<typeof setTimeout> | undefined;

  readonly view = signal(NO_CHAT);

  connect(request: ChatRequest): void {
    clearTimeout(this.again);
    this.request = request;
    this.tries = 0;
    this.view.set({ ...NO_CHAT, agent: request.agent, folder: request.folder });
    this.start(request.workspaceId);
  }

  /** False when it cannot go now: the words stay with whoever wrote them. */
  say(text: string): boolean {
    if (!this.canSay()) return false;
    const id = newId();
    this.socket!.emit('say', { id, text }, (went: boolean) => {
      if (!went) this.unsent((item) => item.id === id);
    });
    this.view.update((view) => ({
      ...view,
      items: [...view.items, { kind: 'you', id, text, at: 'sending' }],
    }));
    return true;
  }

  canSay(): boolean {
    return this.isLive() && this.view().ready;
  }

  answer(id: string, told: { choice?: string; answers?: Answers }): boolean {
    if (!this.isLive()) return false;
    this.socket!.emit('answer', { id, ...told });
    return true;
  }

  stop(): void {
    if (this.isLive()) this.socket!.emit('stop');
  }

  /** Taken back into the composer. */
  forget(id: string): void {
    this.view.update((view) => ({
      ...view,
      items: view.items.filter((item) => item.kind !== 'you' || item.id !== id),
    }));
  }

  override close(): void {
    clearTimeout(this.again);
    super.close();
  }

  protected override opened(): void {
    super.opened();
    this.looked();
  }

  /** What happens in a page nobody has in front of them is told to them in other ways. */
  protected override looked(): void {
    if (this.isLive()) this.socket!.emit('look', !document.hidden);
  }

  protected listen(socket: Socket): void {
    socket.on('events', (events: ChatEvent[], done?: () => void) => {
      this.view.update((view) => withEvents(view, events));
      // What did not arrive before the connection fell is not among what is kept.
      if (events.some((e) => LEFT_BEHIND.includes(e.type) || (e.type === 'note' && !e.n))) {
        this.unsent();
      }
      if (this.view().ready) this.tries = 0;
      done?.();
    });
  }

  private unsent(which: (item: You) => boolean = () => true): void {
    this.view.update((view) => ({
      ...view,
      items: view.items.map((item) =>
        item.kind === 'you' && item.at === 'sending' && which(item)
          ? { ...item, at: 'unsent' }
          : item,
      ),
    }));
  }

  protected ask(wake: boolean): void {
    this.view.update((view) => ({ ...view, ready: false }));
    this.socket?.emit('open', { ...this.request!, after: this.view().n, wake });
  }

  /** The conversation is still there: only the way to it ended. */
  protected override async settle(): Promise<void> {
    await super.settle();
    if (this.phase() !== 'ended' || ++this.tries > TRIES) return;
    this.phase.set('away');
    this.again = setTimeout(() => {
      if (this.phase() === 'away' && this.socket?.connected) this.join();
    }, AGAIN_MS);
  }
}
