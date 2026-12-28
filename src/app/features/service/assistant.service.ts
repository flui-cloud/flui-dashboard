import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Configuration } from '../../core/api';
import { AssistantService } from '../../core/api/api/assistant.service';
import { AgentRequestDto } from '../../core/api/model/agentRequestDto';
import { ConversationDto } from '../../core/api/model/conversationDto';
import { AuthService } from '../../core/services/auth.service';
import { CurrentSurfaceService } from '../../core/services/current-surface.service';
import {
  AgentMessage,
  AgentResult,
  AgentToolStep,
  Conversation,
  Decision,
  PendingAction,
  TurnOptions,
} from './assistant-chat.types';
import { NewVersionService } from '../../core/services/new-version.service';
import { DASHBOARD_OUTDATED } from '../../core/utils/dashboard-contract';
import { TurnFailedError, TurnRefusedError, streamTurn } from './assistant-stream';

export * from './assistant-chat.types';

/** Where releases before this one kept every chat, whoever was signed in. */
const OLD_STORAGE_KEY = 'flui.assistant.history';
const DRAFT = 'draft';
const LOOK_AGAIN_MS = 2000;
const NOT_SENT = 'Your message did not reach Flui. Check your connection and send it again.';

const isDraft = (id: string) => id.startsWith(DRAFT);
const newDraft = (n: number): Conversation => ({
  id: `${DRAFT}-${n}`,
  title: 'New chat',
  messages: [],
  loaded: true,
});

/**
 * The chats of whoever is signed in, kept by Flui and shown here. The page
 * sends only what was just typed; a demo visit has no account to keep them
 * under, so its chat lives in this page and goes with it.
 */
@Injectable({ providedIn: 'root' })
export class AssistantChatService {
  private readonly api = inject(AssistantService);
  private readonly config = inject(Configuration);
  private readonly version = inject(NewVersionService);
  private readonly auth = inject(AuthService);
  private readonly currentSurface = inject(CurrentSurfaceService);
  private drafts = 1;
  private abort: AbortController | null = null;
  private owner: string | null = null;

  private readonly _conversations = signal<Conversation[]>([newDraft(1)]);
  private readonly _activeId = signal(`${DRAFT}-1`);
  /** Only for a chat Flui does not keep: what has to be sent back with the decision. */
  private readonly pendingMessages = signal<AgentMessage[]>([]);
  private readonly pendingOpts = signal<TurnOptions | null>(null);

  readonly conversations = this._conversations.asReadonly();
  readonly activeId = this._activeId.asReadonly();
  readonly messages = computed(() => this.find(this._activeId())?.messages ?? []);

  readonly displayMessages = computed(() =>
    this.messages().filter(
      (m) => (m.role === 'user' || m.role === 'assistant') && m.content != null && m.content !== '',
    ),
  );

  readonly loading = signal(false);
  readonly sending = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingActions = signal<PendingAction[]>([]);
  // Server-wide destructive enablement (MCP_ALLOW_DESTRUCTIVE), surfaced for the banner.
  readonly destructiveEnabled = signal(false);

  readonly streamingText = signal('');
  readonly streamingSteps = signal<AgentToolStep[]>([]);

  readonly contextLong = computed(() => {
    const msgs = this.displayMessages();
    return msgs.length >= 20 || msgs.reduce((s, m) => s + (m.content?.length ?? 0), 0) >= 8000;
  });

  constructor() {
    try {
      localStorage.removeItem(OLD_STORAGE_KEY);
    } catch {
      // Without storage there is nothing to remove.
    }
    effect(() => {
      const person = this.auth.currentUser()?.userId ?? null;
      untracked(() => void this.openFor(person));
    });
    this.api.assistantControllerInfo().subscribe({
      next: (info: any) => this.destructiveEnabled.set(!!info?.capabilities?.destructiveEnabled),
      error: () => this.destructiveEnabled.set(false),
    });
  }

  newConversation(): void {
    const existing = this._conversations().find((c) => isDraft(c.id) && !c.messages.length);
    this.leave();
    if (existing) {
      this._activeId.set(existing.id);
      return;
    }
    const draft = newDraft(++this.drafts);
    this._conversations.update((cs) => [draft, ...cs]);
    this._activeId.set(draft.id);
  }

  switchTo(id: string): void {
    if (id === this._activeId() && this.find(id)?.loaded) return;
    this.leave();
    this._activeId.set(id);
    if (!isDraft(id)) void this.load(id);
  }

  clear(): void {
    this.deleteConversation(this._activeId());
  }

  deleteConversation(id: string): void {
    if (isDraft(id)) return this.dropped(id);
    this.api.assistantConversationsControllerRemove(id).subscribe({
      next: () => this.dropped(id),
      error: (e: HttpErrorResponse) => {
        if (e.status === 404) this.dropped(id);
        else this.error.set('This chat could not be deleted. Try again.');
      },
    });
  }

  send(content: string, opts?: TurnOptions): void {
    const id = this._activeId();
    const first = !this.find(id)?.messages.length;
    this.patch(id, (c) => ({
      ...c,
      title: first ? content.slice(0, 60) : c.title,
      lastUsedAt: new Date().toISOString(),
      messages: [...c.messages, { role: 'user', content }],
    }));
    this.pendingOpts.set(opts ?? null);
    this.clearPending();
    void this.turn(id, (kept) => ({
      messages: (kept
        ? [{ role: 'user', content }]
        : this.messages().map(toModel)) as AgentRequestDto['messages'],
    }));
  }

  approvePending({ approved, typedNames }: Decision): void {
    const messages = this.pendingMessages();
    const id = this._activeId();
    this.pendingActions.set([]);
    void this.turn(id, (kept) => ({
      ...(kept ? {} : { messages: messages.map(toModel) as AgentRequestDto['messages'] }),
      approvedToolCallIds: approved,
      ...(typedNames ? { typedNames } : {}),
    }));
  }

  private async turn(
    startedAs: string,
    what: (kept: boolean) => Partial<AgentRequestDto>,
  ): Promise<void> {
    this.abort?.abort();
    const controller = new AbortController();
    this.abort = controller;
    this.error.set(null);
    this.sending.set(true);
    this.streamingText.set('');
    this.streamingSteps.set([]);
    const current = () => this.abort === controller;

    let id = startedAs;
    try {
      if (this.keepsChats() && isDraft(id)) id = await this.keep(id);
      if (!current()) return;
      const kept = !isDraft(id);
      const result = await streamTurn(
        {
          url: `${this.config.basePath ?? ''}/api/v1/assistant/v1/agent/stream`,
          token: this.auth.getToken(),
          body: {
            ...what(kept),
            ...(kept ? { conversationId: id } : {}),
            ...this.context(),
          },
          signal: controller.signal,
        },
        (event) => {
          if (!current()) return;
          if (event.type === 'delta') this.streamingText.update((t) => t + (event.text ?? ''));
          if (event.type === 'step' && event.step) {
            this.streamingSteps.update((s) => [...s, event.step!]);
          }
        },
      );
      if (!current()) return;
      this.finish();
      this.show(id, result);
    } catch (error) {
      if (!current()) return;
      if (error instanceof TurnRefusedError && error.code === DASHBOARD_OUTDATED) {
        this.version.refuse();
      }
      const lost = !(error instanceof TurnFailedError || error instanceof TurnRefusedError);
      if (lost && !isDraft(id)) return this.pickUp(id, controller);
      this.finish();
      this.error.set(messageOf(error));
    }
  }

  /** The connection went, the answer did not: it is waited for, never asked for twice. */
  private async pickUp(id: string, controller: AbortController): Promise<void> {
    const mine = this.messages().at(-1)?.content;
    while (this.abort === controller) {
      try {
        const kept = await this.read(id);
        if (this.abort !== controller) return;
        if (!kept.answering) {
          const arrived = (kept.messages as AgentMessage[]).some((m) => m.content === mine);
          this.finish();
          if (!arrived && mine) return this.error.set(NOT_SENT);
          this.adopt(kept);
          if (unanswered(kept)) this.error.set('The answer was not finished. Ask again.');
          return;
        }
      } catch (error) {
        const status = (error as HttpErrorResponse).status;
        if (status >= 400 && status < 500) {
          this.finish();
          this.error.set(messageOf(error));
          return;
        }
      }
      await pause(LOOK_AGAIN_MS, controller.signal);
    }
  }

  /** Whose chats are on screen: another person starts from an empty list. */
  private async openFor(person: string | null): Promise<void> {
    if (person === this.owner) return;
    this.owner = person;
    this.leave();
    const draft = newDraft(++this.drafts);
    this._conversations.set([draft]);
    this._activeId.set(draft.id);
    if (!person || !this.keepsChats()) return;
    try {
      const list = await firstValueFrom(this.api.assistantConversationsControllerList());
      if (this.owner !== person) return;
      this._conversations.update((cs) => [
        ...cs,
        ...list.map(({ id, title, lastUsedAt, waiting }) => ({
          id,
          title,
          lastUsedAt,
          waiting,
          messages: [],
          loaded: false,
        })),
      ]);
    } catch {
      // The list is asked for again with the next page; a new chat works meanwhile.
    }
  }

  private keepsChats(): boolean {
    return !this.auth.holdsToken();
  }

  /** The chat gets its place at Flui with its first message. */
  private async keep(draft: string): Promise<string> {
    const { id } = await firstValueFrom(this.api.assistantConversationsControllerCreate({}));
    this.patch(draft, (c) => ({ ...c, id }));
    if (this._activeId() === draft) this._activeId.set(id);
    return id;
  }

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    try {
      const kept = await this.read(id);
      if (this._activeId() !== id) return;
      this.adopt(kept);
      if (kept.answering) {
        const controller = new AbortController();
        this.abort = controller;
        this.sending.set(true);
        void this.pickUp(id, controller);
      }
    } catch (error) {
      if (this._activeId() !== id) return;
      if ((error as HttpErrorResponse).status === 404) this.dropped(id);
      this.error.set(messageOf(error));
    } finally {
      this.loading.set(false);
    }
  }

  private read(id: string): Promise<ConversationDto> {
    return firstValueFrom(this.api.assistantConversationsControllerGet(id));
  }

  private adopt(kept: ConversationDto): void {
    this.patch(kept.id, (c) => ({
      ...c,
      title: kept.title,
      lastUsedAt: kept.lastUsedAt,
      waiting: kept.waiting,
      messages: kept.messages as unknown as AgentMessage[],
      loaded: true,
    }));
    if (this._activeId() === kept.id) {
      this.pendingActions.set(kept.pending as unknown as PendingAction[]);
    }
  }

  private context(): Partial<AgentRequestDto> {
    const opts = this.pendingOpts();
    // Absent on pages that describe nothing about themselves, which is most of them.
    const surface = this.currentSurface.current();
    return {
      ...(opts?.model ? { model: opts.model } : {}),
      ...(opts?.provider ? { provider: opts.provider as AgentRequestDto.ProviderEnum } : {}),
      ...(opts?.connectionId ? { connectionId: opts.connectionId } : {}),
      ...(surface
        ? {
            surface: surface as unknown as AgentRequestDto['surface'],
            surfaceRevision: surface.surface.revision,
          }
        : {}),
    };
  }

  private show(id: string, result: AgentResult): void {
    if (result.type !== 'message') {
      this.pendingMessages.set(result.messages ?? []);
      this.pendingActions.set(result.pending ?? []);
      this.patch(id, (c) => ({ ...c, waiting: true }));
      return;
    }
    const before = this.find(id)?.messages ?? [];
    const messages = (result.messages ?? []).map((m, i) => ({ ...m, ...drawn(before[i]) }));
    let last = messages.length - 1;
    while (last >= 0 && !(messages[last].role === 'assistant' && messages[last].content)) last--;
    if (last >= 0) messages[last] = { ...messages[last], ...drawn(result) };
    this.patch(id, (c) => ({ ...c, messages, waiting: false }));
    this.clearPending();
  }

  private dropped(id: string): void {
    const wasActive = this._activeId() === id;
    this._conversations.update((cs) => cs.filter((c) => c.id !== id));
    if (wasActive) this.newConversation();
  }

  private leave(): void {
    this.abort?.abort();
    this.finish();
    this.error.set(null);
    this.clearPending();
  }

  private finish(): void {
    this.abort = null;
    this.sending.set(false);
    this.streamingText.set('');
    this.streamingSteps.set([]);
  }

  private clearPending(): void {
    this.pendingActions.set([]);
    this.pendingMessages.set([]);
  }

  private find(id: string): Conversation | undefined {
    return this._conversations().find((c) => c.id === id);
  }

  private patch(id: string, change: (c: Conversation) => Conversation): void {
    this._conversations.update((cs) => cs.map((c) => (c.id === id ? change(c) : c)));
  }
}

type Drawn = Pick<AgentMessage, 'steps' | 'uiActions' | 'operationPending' | 'docLinks'>;

/** What the screen draws next to an answer, only where there is any. */
function drawn(from: Drawn | undefined): Drawn {
  return {
    ...(from?.steps?.length ? { steps: from.steps } : {}),
    ...(from?.uiActions?.length ? { uiActions: from.uiActions } : {}),
    ...(from?.operationPending?.length ? { operationPending: from.operationPending } : {}),
    ...(from?.docLinks?.length ? { docLinks: from.docLinks } : {}),
  };
}

function toModel({
  steps: _s,
  uiActions: _u,
  operationPending: _o,
  docLinks: _d,
  ...m
}: AgentMessage) {
  return m;
}

function unanswered(kept: ConversationDto): boolean {
  return (
    !kept.pending.length && (kept.messages.at(-1) as { role?: string } | undefined)?.role === 'user'
  );
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function messageOf(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const said = (error.error as { message?: unknown } | null)?.message;
    if (typeof said === 'string') return said;
    return error.status ? 'Request failed' : NOT_SENT;
  }
  return error instanceof Error && error.message ? error.message : 'Request failed';
}
