import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService as ApiAuthService } from '../../core/api/api/auth.service';
import { InboxItemDto } from '../../core/api/model/inboxItemDto';
import { NotifyChoicesService } from '../../core/services/notify-choices.service';
import { InboxStore } from '../../core/services/inbox.store';
import { NotifyDialogService } from '../../features/components/notify/notify-dialog.service';
import { AgentRequestsStore } from '../../features/components/agents/agent-requests.store';
import {
  CLOSE_TAB,
  FROM_AGENT_QUERY_PARAM,
  FROM_AGENT_VALUE,
  RETURN_TO_AGENT_DELAY_MS,
  ReturnToAgentState,
} from '../../features/components/agents/return-to-agent';
import {
  AgentProposal,
  COMMAND_STATUS,
  RequestAnswer,
  outcomeOf,
  subjectOf,
} from '../../features/model/agent-cycle.models';
import { formatTimeSince } from '../../features/model/dns.models';
import { isAlarm, statusOf } from '../../features/model/inbox.models';
import { FlIcon } from '../../ui/primitives/icon';
import { StatusTone } from '../../ui/primitives/status';
import { ApprovalCard } from '../ui/approval-card';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { NotifyOffer } from '../ui/notify-offer';
import { PhoneWaiting } from '../ui/waiting';

/** The next request takes the place of the one just answered: a second tap must not reach it. */
export const COOLING_MS = 800;
const FIRST_ALARMS = 5;

const LOOKS: Record<StatusTone, { icon: string; disc: string }> = {
  success: { icon: 'lucideCheck', disc: 'good' },
  warning: { icon: 'lucideTriangleAlert', disc: 'warn' },
  error: { icon: 'lucideX', disc: 'bad' },
  progress: { icon: 'lucideLoaderCircle', disc: 'soft' },
  neutral: { icon: 'lucideInfo', disc: 'plain' },
};

/** What waits for an answer, and below it what happened lately. Opening it answers nothing. */
@Component({
  selector: 'app-approvals-screen',
  imports: [PhoneWaiting, RouterLink, FlIcon, ApprovalCard, NotifyOffer, PhoneBar],
  providers: [PHONE_ICONS, AgentRequestsStore],
  host: { class: 'fa-screen fa-screen--ground' },
  template: `
    <app-bar title="Inbox" />
    <div class="fa-body fa-body--cards">
      @if (requests.answerError() ?? inbox.problem(); as said) {
        <p class="fa-note" role="alert">{{ said }}</p>
      }
      @if (requests.loadError(); as said) {
        <p class="fa-note" role="alert">{{ said }}</p>
      } @else if (inbox.stale()) {
        <p class="fa-note" role="alert" data-testid="stale">
          Flui did not answer. This may be out of date.
        </p>
      }
      @if (returning(); as how) {
        <p class="fa-note fa-note--quiet" role="status" data-testid="return-to-agent">
          {{ how === 'closing' ? 'Back to your agent' : 'Done. Go back to your agent.' }}
        </p>
      }
      <app-notify-offer />
      @for (request of requests.waiting(); track request.id; let first = $first) {
        <app-approval-card
          [proposal]="request"
          [first]="first"
          [agentName]="names()[request.keyId ?? ''] ?? null"
          [busy]="held()"
          (decide)="answer($event)"
        />
      }
      @for (item of others(); track item.id) {
        <a
          class="fa-card fa-card--rows"
          [routerLink]="item.path"
          [queryParams]="item.query"
          (click)="inbox.markRead([item.id])"
          data-testid="waiting"
        >
          <span class="fa-line fa-line--tall">
            <span class="fa-disc fa-disc--warn"><fl-icon name="lucideHand" [size]="16" /></span>
            <span class="fa-line__text fa-line__name--strong">{{ item.title }}</span>
            <fl-icon name="lucideChevronRight" [size]="18" />
          </span>
        </a>
      }

      @for (one of settled(); track one.id) {
        <article class="fa-card" data-testid="answered">
          <div class="fa-line" style="min-height: 44px; padding: 0">
            <span class="fa-disc fa-disc--{{ one.look.disc }}"
              ><fl-icon
                [name]="one.look.icon"
                [size]="16"
                [class.fa-turning]="one.look.disc === 'soft'"
            /></span>
            <span class="fa-line__text">
              <span class="fa-line__name--strong">{{ one.title }}</span>
              <span class="fa-line__note">{{ one.note }}</span>
            </span>
          </div>
          @if (one.detail) {
            <p class="fa-card__text">{{ one.detail }}</p>
          }
          @if (one.uncertain) {
            <div class="fa-card__acts">
              <button
                type="button"
                class="fa-btn"
                style="width: 100%"
                [disabled]="held()"
                (click)="requests.check(one.id)"
                data-testid="check-again"
              >
                Check again
              </button>
              <button
                type="button"
                class="fa-btn fa-btn--soft fa-btn--grow"
                [disabled]="held()"
                (click)="requests.settle(one.id, true)"
              >
                It worked
              </button>
              <button
                type="button"
                class="fa-btn fa-btn--soft fa-btn--grow"
                [disabled]="held()"
                (click)="requests.settle(one.id, false)"
              >
                It did not
              </button>
            </div>
          }
        </article>
      }

      @if (alarms().length) {
        <div style="display: flex; align-items: center; justify-content: space-between">
          <h2 class="fa-heading" style="margin-top: 8px">Needs a look</h2>
          <button
            type="button"
            class="fa-btn fa-btn--plain fa-btn--link"
            style="padding: 0 8px"
            (click)="seen()"
            data-testid="seen"
          >
            Mark as read
          </button>
        </div>
        <ul class="fa-list fa-card fa-card--rows" aria-label="Needs a look">
          @for (item of shownAlarms(); track item.id) {
            <li class="fa-with-act">
              <a
                class="fa-line fa-line--tall"
                [routerLink]="item.path"
                [queryParams]="item.query"
                (click)="inbox.markRead([item.id])"
                data-testid="alarm"
              >
                <span class="fa-disc fa-disc--{{ item.look.disc }}"
                  ><fl-icon [name]="item.look.icon" [size]="16"
                /></span>
                <span class="fa-line__text">
                  <span class="fa-notice fa-line__name--strong">{{ item.title }}</span>
                  <span class="fa-line__note">{{ item.body ?? item.since }}</span>
                </span>
                @if (item.path) {
                  <fl-icon name="lucideChevronRight" [size]="18" />
                }
              </a>
              @if (choices.available() && (item.applicationId || item.projectId)) {
                <button
                  type="button"
                  class="fa-round"
                  [attr.aria-label]="'Notifications like: ' + item.title"
                  (click)="notify.openFor(item)"
                  data-testid="notify"
                >
                  <fl-icon name="lucideBell" [size]="18" />
                </button>
              }
            </li>
          }
        </ul>
        @if (alarms().length > shownAlarms().length) {
          <button
            type="button"
            class="fa-btn fa-btn--soft"
            (click)="everyAlarm.set(true)"
            data-testid="every-alarm"
          >
            Show all {{ alarms().length }}
          </button>
        }
      }

      @if (requests.loading() && !requests.all().length) {
        <app-waiting like="card" />
      } @else if (nothing()) {
        <div class="fa-empty" [style.flex]="lately().length ? 'none' : null">
          <span class="fa-disc fa-disc--large fa-disc--good"
            ><fl-icon name="lucideCheck" [size]="32"
          /></span>
          <h2 class="fa-empty__title">Nothing waits for you</h2>
        </div>
      }

      @if (lately().length) {
        <div style="display: flex; align-items: center; justify-content: space-between">
          <h2 class="fa-heading" style="margin-top: 8px">Lately</h2>
          <button
            type="button"
            class="fa-btn fa-btn--plain fa-btn--link"
            style="padding: 0 8px"
            (click)="clear()"
            data-testid="clear"
          >
            Clear
          </button>
        </div>
        <ul class="fa-list fa-card fa-card--rows">
          @for (item of lately(); track item.id) {
            <li class="fa-with-act">
              <a
                class="fa-line fa-line--tall"
                [routerLink]="item.path"
                [queryParams]="item.query"
                (click)="inbox.markRead([item.id])"
                data-testid="notice"
              >
                <span class="fa-disc fa-disc--{{ item.look.disc }}"
                  ><fl-icon
                    [name]="item.look.icon"
                    [size]="16"
                    [class.fa-turning]="item.look.disc === 'soft'"
                /></span>
                <span class="fa-line__text">
                  <span class="fa-notice" [class.fa-line__name--strong]="!item.read">{{
                    item.title
                  }}</span>
                  <span class="fa-line__note">{{ item.since }}</span>
                </span>
              </a>
              @if (choices.available() && (item.applicationId || item.projectId)) {
                <button
                  type="button"
                  class="fa-round"
                  [attr.aria-label]="'Notifications like: ' + item.title"
                  (click)="notify.openFor(item)"
                  data-testid="notify"
                >
                  <fl-icon name="lucideBell" [size]="18" />
                </button>
              }
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class ApprovalsScreen implements OnInit {
  private readonly keys = inject(ApiAuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyed = inject(DestroyRef);
  protected readonly inbox = inject(InboxStore);
  protected readonly requests = inject(AgentRequestsStore);
  protected readonly choices = inject(NotifyChoicesService);
  protected readonly notify = inject(NotifyDialogService);
  private readonly closeTab = inject(CLOSE_TAB);
  private readonly cooling = signal(false);
  protected readonly held = computed(() => this.requests.busy() !== null || this.cooling());
  protected readonly returning = signal<ReturnToAgentState | null>(null);
  protected readonly names = signal<Record<string, string>>({});

  protected readonly settled = computed(() => {
    const { id } = this.requests.answered() ?? {};
    const open = (p: AgentProposal) => !!p.command && !p.command.finished;
    const shown = this.requests.recent().filter(open);
    const followed = this.requests.answered();
    return (id && followed ? [followed, ...shown] : shown).map((p) => {
      const outcome = outcomeOf(p);
      return {
        id: p.id,
        title: `${p.sentence.charAt(0).toUpperCase()}${p.sentence.slice(1)}`,
        note: [outcome.label, subjectOf(p)].filter(Boolean).join(', '),
        detail: outcome.detail,
        look: LOOKS[outcome.tone],
        uncertain: p.command?.status === COMMAND_STATUS.UNCERTAIN,
      };
    });
  });

  /** Waiting for something other than a request drawn above. */
  protected readonly others = computed(() => {
    const drawn = this.requests.waiting().map((p) => p.id);
    return this.inbox
      .latest()
      .filter((i) => i.state === 'waiting' && !drawn.some((id) => i.link?.includes(id)))
      .map(toRow);
  });
  protected readonly alarms = computed(() => this.inbox.latest().filter(isAlarm).map(toRow));
  protected readonly everyAlarm = signal(false);
  protected readonly shownAlarms = computed(() =>
    this.everyAlarm() ? this.alarms() : this.alarms().slice(0, FIRST_ALARMS),
  );
  protected readonly nothing = computed(
    () =>
      !this.requests.loadError() &&
      !this.inbox.stale() &&
      !this.requests.waiting().length &&
      !this.others().length &&
      !this.alarms().length &&
      !this.settled().length,
  );
  protected readonly lately = computed(() =>
    this.inbox
      .latest()
      .filter((i) => i.state !== 'waiting' && !isAlarm(i))
      .map(toRow),
  );

  private readonly order = computed(() =>
    this.requests
      .waiting()
      .map((p) => p.id)
      .join(),
  );
  private cooled: ReturnType<typeof setTimeout> | undefined;
  private closing: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      this.order();
      this.cooling.set(true);
      clearTimeout(this.cooled);
      this.cooled = setTimeout(() => this.cooling.set(false), COOLING_MS);
    });
    this.destroyed.onDestroy(() => {
      clearTimeout(this.cooled);
      clearTimeout(this.closing);
    });
  }

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyed))
      .subscribe((params) => this.requests.follow(params.get('proposalId')));
    this.requests.load();
    this.inbox.show('inbox');
    void this.inbox.load();
    this.keys
      .apiKeysControllerListApiKeys()
      .pipe(takeUntilDestroyed(this.destroyed))
      .subscribe({
        next: (list) =>
          this.names.set(Object.fromEntries((list ?? []).map(({ id, name }) => [id, name]))),
        error: () => undefined,
      });
  }

  protected answer(answer: RequestAnswer): void {
    if (this.requests.busy() !== null) return;
    this.requests.answer(answer, () => {
      void this.inbox.load();
      const { queryParamMap } = this.route.snapshot;
      const fromAgent = queryParamMap.get(FROM_AGENT_QUERY_PARAM) === FROM_AGENT_VALUE;
      if (fromAgent && answer.id === this.requests.followedId()) this.goBackToAgent();
    });
  }

  private goBackToAgent(): void {
    this.returning.set('closing');
    this.closing = setTimeout(() => {
      if (!this.closeTab()) this.returning.set('stays-open');
    }, RETURN_TO_AGENT_DELAY_MS);
  }

  protected seen(): void {
    void this.inbox.markRead(this.alarms().map((i) => i.id));
  }

  protected clear(): void {
    void this.inbox.archive(
      this.lately()
        .filter((i) => i.state !== 'running')
        .map((i) => i.id),
    );
  }
}

function toRow(item: InboxItemDto) {
  const [path, query] = (item.link ?? '').split('?');
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    read: item.read,
    state: item.state,
    applicationId: item.applicationId,
    projectId: item.projectId,
    since: formatTimeSince(item.changedAt),
    look: LOOKS[statusOf(item).tone],
    path: path || null,
    query: Object.fromEntries(new URLSearchParams(query ?? '')),
  };
}
