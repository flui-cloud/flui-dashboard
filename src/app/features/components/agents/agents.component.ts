import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideKeyRound } from '@ng-icons/lucide';
import { AuthService as ApiAuthService } from '../../../core/api/api/auth.service';
import { AppConfigService } from '../../../core/services/app-config.service';
import { LayoutService } from '../../../core/services/layout.service';
import { PermissionService } from '../../../core/services/permission.service';
import {
  AgentActivityPage,
  AgentIdentityActivity,
  identityNamesByAccount,
  namedActor,
} from '../../model/agent-activity.models';
import {
  AgentConcession,
  ConcessionOperation,
  RequestAnswer,
  ceilingSentence,
  expiredCount,
  standingConcessions,
} from '../../model/agent-cycle.models';
import { IntroHelp } from '../../introductions/intro-help';
import { IntroStage } from '../../introductions/intro-stage';
import { AgentCycleService } from '../../service/agent-cycle.service';
import { AgentActivityLogComponent } from './agent-activity-log.component';
import { AgentConcessionsTableComponent } from './agent-concessions-table.component';
import { AgentRequestsPanel } from './agent-requests-panel';
import { AgentRequestsStore, messageOf } from './agent-requests.store';
import { AgentRevokeDialogComponent } from './agent-revoke-dialog.component';
import { AgentSkill, AgentSkillService } from '../settings/agent-keys/agent-skill.service';
import { ConnectAgentComponent } from '../settings/agent-keys/connect-agent.component';
import { CurrentSurfaceService } from '../../../core/services/current-surface.service';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import {
  AgentGrantRow,
  AgentRequestRow,
  AgentsSurfaceInput,
  AgentsSurfaceRevision,
  buildAgentsSurface,
  presentedContent,
} from './agents-surface';
import {
  CLOSE_TAB,
  FROM_AGENT_QUERY_PARAM,
  FROM_AGENT_VALUE,
  RETURN_TO_AGENT_DELAY_MS,
  ReturnToAgentState,
} from './return-to-agent';

@Component({
  selector: 'app-agents',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    FlPageHeader,
    FlPanel,
    FlAlert,
    FlButton,
    FlIcon,
    IntroHelp,
    IntroStage,
    AgentActivityLogComponent,
    AgentRequestsPanel,
    AgentConcessionsTableComponent,
    AgentRevokeDialogComponent,
    ConnectAgentComponent,
  ],
  providers: [AgentRequestsStore, provideIcons({ lucideKeyRound })],
  template: `
    <ng-template #first>
      <a
        flButton="primary"
        routerLink="/settings"
        fragment="agent-keys"
        data-testid="configure-key-link"
      >
        <fl-icon name="lucideKeyRound" />
        Configure key
      </a>
    </ng-template>

    @if (nothingYet()) {
      <app-intro-stage section="agents" [action]="first" [blocked]="noKeys" />
    } @else {
      <div class="fl-page">
        <fl-page-header title="Agents">
          <app-intro-help headerStatus section="agents" [action]="first" />
          <span headerMeta
            >What your agents ask to do, what they may already do, and what they did</span
          >
          <ng-container headerActions>
            <a
              flButton
              routerLink="/settings"
              fragment="agent-keys"
              data-testid="configure-key-link"
            >
              <fl-icon name="lucideKeyRound" />
              Configure key
            </a>
          </ng-container>
        </fl-page-header>

        @if (!requestsFirst()) {
          <ng-container *ngTemplateOutlet="intro" />
        }

        @if (returnToAgent(); as state) {
          <fl-alert
            tone="info"
            title="Answer sent. Go back to your agent."
            data-testid="return-to-agent"
          >
            @if (state === 'closing') {
              Flui does the rest, and your agent reads the result. This tab closes by itself.
            } @else {
              Flui does the rest, and your agent reads the result. You can close this tab.
            }
          </fl-alert>
        }

        @if (requests.loadError() ?? loadError(); as e) {
          <fl-alert tone="error" title="Could not load">{{ e }}</fl-alert>
        }

        <app-agent-requests-panel
          data-testid="group-waiting"
          [waiting]="requests.waiting()"
          [loading]="requests.loading()"
          [answered]="requests.answered()"
          [recent]="requests.recent()"
          [note]="waitingNote()"
          [deciding]="requests.busy()"
          [held]="requests.held()"
          [decideError]="requests.answerError()"
          [keyNames]="keyNames()"
          (decide)="answer($event)"
          (check)="requests.check($event)"
          (settle)="requests.settle($event.id, $event.happened)"
        />

        @if (requestsFirst()) {
          <ng-container *ngTemplateOutlet="intro" />
        }

        <app-agent-concessions-table
          data-testid="group-granted"
          [concessions]="concessions()"
          [busy]="revoking()"
          [note]="grantedNote()"
          (revoke)="openRevoke($event)"
        />

        @if (activityError(); as e) {
          <section class="fl-stack" data-testid="group-activity">
            <fl-panel title="Activity">
              <span
                panelActions
                class="text-fl-caption text-fl-ink-muted"
                data-testid="activity-count"
              >
                {{ activityNote() }}
              </span>
              <fl-alert tone="error" title="Could not load activity">
                <span data-testid="activity-error-banner">{{ e }}</span>
              </fl-alert>
            </fl-panel>
          </section>
        } @else {
          <app-agent-activity-log
            data-testid="group-activity"
            [entries]="activity().entries"
            [identities]="actingIdentities()"
            [scope]="activity().scope"
            [total]="activity().total"
            [keyNames]="keyNames()"
            [identityNames]="identityNames()"
            [note]="activityNote()"
          />
        }
      </div>
    }

    <ng-template #intro>
      <app-connect-agent [skill]="skill()" [skillError]="skillError()" />

      <fl-alert tone="info" title="An agent can never do more than you can." data-testid="ceiling">
        {{ ceiling() }}
      </fl-alert>
    </ng-template>

    @if (revokeTarget(); as target) {
      <app-agent-revoke-dialog
        [concession]="target"
        [running]="running()"
        [loading]="loadingRunning()"
        [busy]="revoking() === target.id"
        [error]="revokeError()"
        (dismissed)="closeRevoke()"
        (confirm)="confirmRevoke($event.alsoStop)"
      />
    }
  `,
})
export class AgentsComponent implements OnInit, OnDestroy {
  private readonly cycle = inject(AgentCycleService);
  private readonly keys = inject(ApiAuthService);
  private readonly perms = inject(PermissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly skills = inject(AgentSkillService);
  private readonly currentSurface = inject(CurrentSurfaceService);
  private readonly closeTab = inject(CLOSE_TAB);
  private readonly destroyed = inject(DestroyRef);
  protected readonly requests = inject(AgentRequestsStore);
  private readonly layout = inject(LayoutService);

  protected readonly skill = signal<AgentSkill | null>(null);
  protected readonly skillError = signal<string | null>(null);

  protected readonly concessions = signal<AgentConcession[]>([]);
  protected readonly keyNames = signal<Record<string, string>>({});

  protected readonly activity = signal<AgentActivityPage>({
    scope: 'own',
    total: 0,
    limit: 0,
    offset: 0,
    entries: [],
  });
  protected readonly actingIdentities = signal<AgentIdentityActivity[]>([]);
  protected readonly activityError = signal<string | null>(null);

  protected readonly identityNames = signal<Record<string, string>>({});

  protected readonly loadError = signal<string | null>(null);

  protected readonly revokeTarget = signal<AgentConcession | null>(null);
  protected readonly running = signal<ConcessionOperation[]>([]);
  protected readonly loadingRunning = signal(false);
  protected readonly revoking = signal<string | null>(null);
  protected readonly revokeError = signal<string | null>(null);

  protected readonly noKeys =
    inject(AppConfigService).authMode === 'oidc'
      ? null
      : 'This installation signs people in locally. Agent keys need OIDC sign-in.';

  private readonly read = signal<ReadonlySet<string>>(new Set());
  /** Counted apart from the names: one that never acted here has no name to show yet. */
  private readonly identities = signal(0);

  /** No key, no request, nothing granted and nothing done, all of it known and not assumed. */
  protected readonly nothingYet = computed(
    () =>
      this.read().size === 4 &&
      !this.requests.loading() &&
      !this.requests.loadError() &&
      !this.requests.followedId() &&
      !this.requests.all().length &&
      !this.concessions().length &&
      !Object.keys(this.keyNames()).length &&
      !this.identities() &&
      !this.activity().total,
  );

  private fromAgent = false;
  protected readonly returnToAgent = signal<ReturnToAgentState | null>(null);
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  /** Whoever came for one request, or has a small screen, meets the requests before anything else. */
  protected readonly requestsFirst = computed(
    () => this.layout.phone() || !!this.requests.followedId(),
  );

  protected readonly ceiling = computed(() =>
    ceilingSentence(this.perms.isAdmin(), this.perms.permissions().length),
  );

  protected readonly waitingNote = computed(() => {
    const count = this.requests.waiting().length;
    const stale = expiredCount(this.requests.all());
    const head = count === 1 ? '1 request' : `${count} requests`;
    if (!stale) return head;
    return `${head} · ${stale} expired unanswered`;
  });

  protected readonly activityNote = computed(() => {
    const page = this.activity();
    if (this.activityError()) return 'could not be read';
    if (!page.total) return 'nothing yet';
    const calls = page.total === 1 ? '1 call' : `${page.total} calls`;
    return page.scope === 'instance' ? `${calls} · whole instance` : calls;
  });

  protected readonly grantedNote = computed(() => {
    const count = standingConcessions(this.concessions()).length;
    if (!count) return 'none';
    const grants = count === 1 ? '1 grant' : `${count} grants`;
    return `${grants} · all revocable`;
  });

  private readonly surfaceRevision = new AgentsSurfaceRevision();

  readonly surface = computed(() => {
    const target = this.requests.followedId();
    const input: AgentsSurfaceInput = {
      ceiling: this.ceiling(),
      waitingRows: this.requests.waiting().map((proposal): AgentRequestRow => ({
        proposal,
        agentName: this.agentName(proposal.keyId),
      })),
      loadingWaiting: this.requests.loading(),
      followedProposalId: target,
      followedAnsweredStatus: this.requests.answered()?.status ?? null,
      expiredCount: expiredCount(this.requests.all()),
      grantRows: standingConcessions(this.concessions()).map((concession): AgentGrantRow => ({
        concession,
        agentName: this.agentName(concession.keyId),
      })),
      activityTotal: this.activity().total,
      activityScope: this.activity().scope,
      activityShownCount: this.activity().entries.length,
      actorRows: this.actingIdentities().map((identity) => ({
        identity,
        name: namedActor(identity, this.keyNames(), this.identityNames()),
      })),
      revokeTarget: this.revokeTarget(),
    };
    return buildAgentsSurface(input, {
      revision: this.surfaceRevision.next(presentedContent(input)),
      generatedAt: new Date().toISOString(),
    });
  });

  constructor() {
    effect(() => {
      this.currentSurface.set(this.surface());
    });
  }

  ngOnDestroy(): void {
    this.currentSurface.set(null);
    if (this.closeTimer) clearTimeout(this.closeTimer);
  }

  ngOnInit(): void {
    this.perms.load();
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyed))
      .subscribe((params) => this.requests.follow(params.get('proposalId')));
    this.fromAgent =
      this.route.snapshot.queryParamMap.get(FROM_AGENT_QUERY_PARAM) === FROM_AGENT_VALUE;
    this.requests.load();
    this.loadConcessions();
    this.loadKeyNames();
    this.loadActivity();
    this.loadAgentIdentities();
    this.loadSkill();
  }

  private loadSkill(): void {
    this.skills.skill().subscribe({
      next: (doc) => {
        this.skill.set(doc);
        this.skillError.set(null);
      },
      error: () => {
        this.skill.set(null);
        this.skillError.set('The instructions for agents could not be read from this instance.');
      },
    });
  }

  protected agentName(keyId: string | null | undefined): string | null {
    if (!keyId) return null;
    return this.keyNames()[keyId] ?? null;
  }

  private known(what: string): void {
    this.read.update((read) => new Set(read).add(what));
  }

  private loadConcessions(): void {
    this.cycle.listConcessions().subscribe({
      next: (list) => {
        this.concessions.set(list);
        this.known('concessions');
      },
      error: (err: unknown) => {
        this.concessions.set([]);
        this.loadError.set(
          this.loadError() ?? messageOf(err, 'What your agents may already do could not be read.'),
        );
      },
    });
  }

  private loadKeyNames(): void {
    this.keys.apiKeysControllerListApiKeys().subscribe({
      next: (list) => {
        const names: Record<string, string> = {};
        for (const key of list ?? []) names[key.id] = key.name;
        this.keyNames.set(names);
        this.known('keys');
      },
      error: () => this.keyNames.set({}),
    });
  }

  private loadActivity(): void {
    this.cycle.activity().subscribe({
      next: (page) => {
        this.activity.set(page);
        this.activityError.set(null);
        this.known('activity');
      },
      error: (err: unknown) =>
        this.activityError.set(messageOf(err, 'What your agents have done could not be read.')),
    });
    this.cycle.activityIdentities().subscribe({
      next: (page) => this.actingIdentities.set(page.identities),
      error: () => this.actingIdentities.set([]),
    });
  }

  private loadAgentIdentities(): void {
    this.cycle.agentIdentities().subscribe({
      next: (list) => {
        this.identityNames.set(identityNamesByAccount(list ?? []));
        this.identities.set(list?.length ?? 0);
        this.known('identities');
      },
      // Only who runs the installation may ask, and for everybody else there are none.
      error: () => {
        this.identityNames.set({});
        this.known('identities');
      },
    });
  }

  protected answer(answer: RequestAnswer): void {
    this.requests.answer(answer, () => {
      this.loadConcessions();
      if (this.fromAgent && answer.id === this.requests.followedId()) this.sendBackToAgent();
    });
  }

  private sendBackToAgent(): void {
    this.returnToAgent.set('closing');
    this.closeTimer = setTimeout(() => {
      this.closeTimer = null;
      if (!this.closeTab()) this.returnToAgent.set('stays-open');
    }, RETURN_TO_AGENT_DELAY_MS);
  }

  protected openRevoke(concession: AgentConcession): void {
    this.revokeTarget.set(concession);
    this.running.set([]);
    this.revokeError.set(null);
    this.loadingRunning.set(true);
    this.cycle.runningUnder(concession.id).subscribe({
      next: (ops) => {
        this.running.set(ops);
        this.loadingRunning.set(false);
      },
      error: (err: unknown) => {
        this.running.set([]);
        this.loadingRunning.set(false);
        this.revokeError.set(
          messageOf(err, 'What is still running under this permission could not be read.'),
        );
      },
    });
  }

  protected closeRevoke(): void {
    this.revokeTarget.set(null);
    this.running.set([]);
    this.revokeError.set(null);
  }

  protected confirmRevoke(alsoStop: boolean): void {
    const target = this.revokeTarget();
    if (!target) return;
    this.revoking.set(target.id);
    this.revokeError.set(null);
    this.cycle.revoke(target.id, alsoStop).subscribe({
      next: () => {
        this.revoking.set(null);
        this.closeRevoke();
        this.loadConcessions();
      },
      error: (err: unknown) => {
        this.revoking.set(null);
        this.revokeError.set(messageOf(err, 'That permission could not be revoked.'));
      },
    });
  }
}
