import { Injectable, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { InboxService } from '../api/api/inbox.service';
import { InboxCountsDto } from '../api/model/inboxCountsDto';
import { InboxDto } from '../api/model/inboxDto';
import { InboxItemDto } from '../api/model/inboxItemDto';
import { AuthService } from './auth.service';
import { SandboxService } from './sandbox.service';
import { UserEventsService } from './user-events.service';

export type InboxView = 'inbox' | 'waiting' | 'archived';

const NOTHING: InboxCountsDto = { unread: 0, waiting: 0 };
/** Several things often change together: one read tells them all. */
const SETTLE_MS = 250;
export const LOOK_AGAIN_MS = 60_000;

/**
 * What the signed-in person has to know or answer, as the server keeps it. The
 * socket only says "look again", and coming back to the page or to the network
 * looks again by itself, so nothing depends on having heard every event.
 */
@Injectable({ providedIn: 'root' })
export class InboxStore implements OnDestroy {
  private readonly api = inject(InboxService);
  private readonly auth = inject(AuthService);
  private readonly sandbox = inject(SandboxService);
  private readonly events = inject(UserEventsService);

  private readonly _latest = signal<InboxItemDto[]>([]);
  private readonly _other = signal<InboxItemDto[]>([]);
  private readonly _counts = signal<InboxCountsDto>(NOTHING);
  private readonly _view = signal<InboxView>('inbox');
  private readonly _readAt = signal<Date | null>(null);
  private readonly _failed = signal(false);
  private readonly _problem = signal<string | null>(null);
  private readonly owner = signal<string | null>(null);

  /** What is not archived, whichever view the page is on: the bell reads this one. */
  readonly latest = this._latest.asReadonly();
  readonly items = computed(() => (this._view() === 'inbox' ? this._latest() : this._other()));
  readonly unread = computed(() => this._counts().unread);
  readonly waiting = computed(() => this._counts().waiting);
  readonly view = this._view.asReadonly();
  /** When what is on screen was true. */
  readonly readAt = this._readAt.asReadonly();
  /** The last look did not get through: what is on screen may be old. */
  readonly stale = this._failed.asReadonly();
  readonly problem = this._problem.asReadonly();
  /** A visitor of the demo has no Inbox kept for them. */
  readonly available = computed(() => !!this.owner());

  private round = 0;
  private settle: ReturnType<typeof setTimeout> | null = null;
  private readonly timer = setInterval(() => {
    if (!this.events.isConnected() || this._failed()) this.lookAgain();
  }, LOOK_AGAIN_MS);
  private readonly onVisible = () => {
    if (document.visibilityState === 'visible') this.lookAgain();
  };
  private readonly onOnline = () => this.lookAgain();

  constructor() {
    this.events.onInboxChanged(() => this.lookAgain());
    document.addEventListener('visibilitychange', this.onVisible);
    globalThis.addEventListener('online', this.onOnline);

    effect(() => {
      const user = this.auth.currentUser()?.userId || null;
      const visitor = this.sandbox.visitor();
      untracked(() => this.showInboxOf(visitor ? null : user));
    });
    effect(() => {
      if (this.events.isConnected()) untracked(() => this.lookAgain());
    });
  }

  show(view: InboxView): void {
    if (view === this._view() && this._readAt()) return;
    this._view.set(view);
    this._other.set([]);
    if (view !== 'inbox') this._readAt.set(null);
    void this.load();
  }

  async load(): Promise<void> {
    if (!this.owner()) return;
    const round = ++this.round;
    try {
      const view = this._view();
      const [inbox, other] = await Promise.all([
        this.read('inbox'),
        view === 'inbox' ? null : this.read(view),
      ]);
      if (round !== this.round) return;
      this._latest.set(inbox.items);
      this._other.set(other?.items ?? []);
      this._counts.set({ unread: inbox.unread, waiting: inbox.waiting });
      this._readAt.set(new Date());
      this._failed.set(false);
    } catch {
      if (round === this.round) this._failed.set(true);
    }
  }

  markRead(ids?: string[]): Promise<void> {
    const which = ids && new Set(ids);
    const shown = [...this._latest(), ...this._other()];
    if (which && !shown.some((i) => which.has(i.id) && !i.read)) return Promise.resolve();
    return this.change(() => firstValueFrom(this.api.inboxControllerRead({ ids })), {
      items: (i) => (!which || which.has(i.id) ? { ...i, read: true } : i),
    });
  }

  archive(ids: string[]): Promise<void> {
    return this.change(() => firstValueFrom(this.api.inboxControllerArchive({ ids })), {
      gone: 'inbox',
      ids,
    });
  }

  unarchive(ids: string[]): Promise<void> {
    return this.change(() => firstValueFrom(this.api.inboxControllerUnarchive({ ids })), {
      gone: 'archived',
      ids,
    });
  }

  remove(id: string): Promise<void> {
    return this.change(() => firstValueFrom(this.api.inboxControllerRemove(id)), {
      gone: 'everywhere',
      ids: [id],
    });
  }

  dismissProblem(): void {
    this._problem.set(null);
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
    if (this.settle) clearTimeout(this.settle);
    document.removeEventListener('visibilitychange', this.onVisible);
    globalThis.removeEventListener('online', this.onOnline);
  }

  /** Shown at once, and put right by the server's own answer either way. */
  private async change(
    call: () => Promise<unknown>,
    shown: {
      items?: (i: InboxItemDto) => InboxItemDto;
      gone?: InboxView | 'everywhere';
      ids?: string[];
    },
  ): Promise<void> {
    const owner = this.owner();
    if (!owner) return;
    this._problem.set(null);
    this.round++;
    const redraw = (view: InboxView) => (items: InboxItemDto[]) =>
      items
        .filter(
          (i) => !shown.ids?.includes(i.id) || (shown.gone !== view && shown.gone !== 'everywhere'),
        )
        .map((i) => (shown.items ? shown.items(i) : i));
    this._latest.update(redraw('inbox'));
    this._other.update(redraw(this._view()));
    try {
      await call();
    } catch (error) {
      if (this.owner() === owner) {
        this._problem.set(reasonOf(error));
      }
    }
    if (this.owner() === owner) await this.load();
  }

  private read(view: InboxView): Promise<InboxDto> {
    return firstValueFrom(this.api.inboxControllerList(view));
  }

  private lookAgain(): void {
    if (!this.owner() || this.settle) return;
    this.settle = setTimeout(() => {
      this.settle = null;
      void this.load();
    }, SETTLE_MS);
  }

  private showInboxOf(userId: string | null): void {
    if (userId === this.owner()) return;
    this.round++;
    this.owner.set(userId);
    this._latest.set([]);
    this._other.set([]);
    this._counts.set(NOTHING);
    this._view.set('inbox');
    this._readAt.set(null);
    this._failed.set(false);
    this._problem.set(null);
    void this.load();
  }
}

function reasonOf(error: unknown): string {
  const e = error as { status?: number; error?: { message?: unknown } };
  const said = e.error?.message;
  if (e.status && typeof said === 'string') return said;
  return 'Nothing changed. Check your connection and try again.';
}
