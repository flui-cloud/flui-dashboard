import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { InboxStore } from '../../../core/services/inbox.store';
import {
  AgentProposal,
  RequestAnswer,
  isUnderWay,
  recentlyAnswered,
  waitingOn,
} from '../../model/agent-cycle.models';
import { AgentCycleService } from '../../service/agent-cycle.service';

export const LOOK_AGAIN_MS = 2000;
/** One request takes the place of another, answered or just arrived: a tap meant for that one must not reach it. */
export const COOLING_MS = 800;

/**
 * The requests of whoever is signed in, and the one a link pointed at. While
 * Flui carries one out it is read again until it is over; nothing here decides
 * by being opened.
 */
@Injectable()
export class AgentRequestsStore {
  private readonly cycle = inject(AgentCycleService);
  private readonly proposals = signal<AgentProposal[]>([]);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private round = 0;
  private cooled: ReturnType<typeof setTimeout> | undefined;
  private readonly cooling = signal(false);

  readonly followedId = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly busy = signal<string | null>(null);
  readonly answerError = signal<string | null>(null);

  readonly all = this.proposals.asReadonly();

  readonly waiting = computed(() => {
    const live = waitingOn(this.proposals());
    const found = live.find((p) => p.id === this.followedId());
    return found ? [found, ...live.filter((p) => p !== found)] : live;
  });

  /** No request can be answered now. */
  readonly held = computed(() => this.busy() !== null || this.cooling());
  private readonly order = computed(() =>
    this.waiting()
      .map((p) => p.id)
      .join(),
  );

  /** The request a link pointed at, once it can no longer be answered. */
  readonly answered = computed(() => {
    const target = this.followedId();
    if (!target || this.waiting().some((p) => p.id === target)) return null;
    return this.proposals().find((p) => p.id === target) ?? null;
  });

  readonly recent = computed(() =>
    recentlyAnswered(this.proposals()).filter((p) => p !== this.answered()),
  );

  /** The Inbox hears of a request at once, and of an answer given on another device. */
  private readonly inbox = inject(InboxStore);
  private readonly heardOf = computed(() =>
    this.inbox
      .latest()
      .filter((item) => item.state === 'waiting')
      .map((item) => item.id)
      .join(),
  );

  constructor() {
    let known = this.heardOf();
    effect(() => {
      const now = this.heardOf();
      if (now === known) return;
      known = now;
      untracked(() => this.load());
    });
    effect(() => {
      this.order();
      this.cooling.set(true);
      clearTimeout(this.cooled);
      this.cooled = setTimeout(() => this.cooling.set(false), COOLING_MS);
    });
    const seen = () => {
      if (document.visibilityState === 'visible') this.load();
    };
    document.addEventListener('visibilitychange', seen);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', seen);
      this.stop();
      clearTimeout(this.cooled);
    });
  }

  follow(id: string | null): void {
    if (id === this.followedId()) return;
    this.followedId.set(id);
    this.answerError.set(null);
    if (!this.loading()) this.findFollowed();
  }

  load(): void {
    const round = ++this.round;
    this.cycle.listProposals().subscribe({
      next: (list) => {
        if (round !== this.round) return;
        this.proposals.set(list);
        this.loading.set(false);
        this.loadError.set(null);
        this.findFollowed();
        this.keepLooking();
      },
      error: (err: unknown) => {
        if (round !== this.round) return;
        this.loading.set(false);
        this.loadError.set(messageOf(err, 'What your agents are asking for could not be read.'));
      },
    });
  }

  answer(answer: RequestAnswer, done: () => void): void {
    this.busy.set(answer.id);
    this.answerError.set(null);
    this.cycle.decide(answer.id, answer.decision, answer.confirmName).subscribe({
      next: () => {
        this.busy.set(null);
        this.load();
        done();
      },
      error: (err: unknown) => {
        this.busy.set(null);
        this.answerError.set(messageOf(err, 'That answer did not go through.'));
        // Somebody may have answered from another device: show what was recorded.
        if ((err as { status?: number }).status === 409) this.load();
      },
    });
  }

  check(id: string): void {
    this.settleWith(id, this.cycle.check(id), 'It could not be checked now.');
  }

  settle(id: string, happened: boolean): void {
    this.settleWith(id, this.cycle.settle(id, happened), 'That could not be recorded.');
  }

  private settleWith(
    id: string,
    call: ReturnType<AgentCycleService['check']>,
    failed: string,
  ): void {
    this.busy.set(id);
    this.answerError.set(null);
    call.subscribe({
      next: (proposal) => {
        this.busy.set(null);
        this.put(proposal);
        this.keepLooking();
      },
      error: (err: unknown) => {
        this.busy.set(null);
        this.answerError.set(messageOf(err, failed));
      },
    });
  }

  private findFollowed(): void {
    const id = this.followedId();
    if (!id || this.proposals().some((p) => p.id === id)) return;
    this.cycle.proposal(id).subscribe({
      next: (proposal) => {
        this.put(proposal);
        this.keepLooking();
      },
      error: () =>
        this.loadError.set('This request is not here. It may belong to another account.'),
    });
  }

  private keepLooking(): void {
    this.stop();
    const under = this.proposals().filter(isUnderWay);
    if (!under.length) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (document.visibilityState !== 'visible') return;
      for (const { id } of under) {
        this.cycle.proposal(id).subscribe({
          next: (proposal) => {
            this.put(proposal);
            this.keepLooking();
          },
          error: () => this.keepLooking(),
        });
      }
    }, LOOK_AGAIN_MS);
  }

  private stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private put(proposal: AgentProposal): void {
    this.proposals.update((all) =>
      all.some((p) => p.id === proposal.id)
        ? all.map((p) => (p.id === proposal.id ? proposal : p))
        : [proposal, ...all],
    );
  }
}

export function messageOf(err: unknown, fallback: string): string {
  const message = (err as { error?: { message?: unknown } } | null)?.error?.message;
  if (typeof message === 'string' && message.trim()) return message;
  if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  return fallback;
}
