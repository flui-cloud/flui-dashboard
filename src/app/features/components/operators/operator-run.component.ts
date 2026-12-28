import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { OperatorsService } from '../../../core/api/api/operators.service';
import { OperatorRunDto } from '../../../core/api/model/operatorRunDto';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { whenBack } from '../../../core/state/when-back';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import {
  PROPOSAL_DECISION,
  ProposalDecision,
  offersAlways,
  outcomeOf,
  sentenceParts,
} from '../../model/agent-cycle.models';
import { formatTimeSince } from '../../model/dns.models';
import {
  WATCH_ICONS,
  handoffOf,
  isGoingOn,
  requestOf,
  resultOf,
  waitsForYou,
} from '../../model/operators.models';
import { AgentCycleService } from '../../service/agent-cycle.service';
import { WorkspaceHandoffService } from '../../service/workspace-handoff.service';
import { riskOf } from '../agents/agent-request-risk';
import { requestInView } from '../agents/request-in-view';
import { RequestLines } from '../agents/request-lines';
import { OPERATOR_ICONS } from './operator-icons';
import { saidBy } from './operators.component';

const LOOK_AGAIN_MS = 2_000;

/** One problem from start to end: what started it, what was read, what was asked, how it ended. */
@Component({
  selector: 'app-operator-run',
  imports: [
    RouterLink,
    FlAlert,
    FlPageHeader,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlButton,
    FlIcon,
    RequestLines,
  ],
  providers: [OPERATOR_ICONS],
  template: `
    <div class="fl-page max-w-[760px]">
      @if (run(); as run) {
        <fl-page-header
          [title]="run.application.name"
          [breadcrumb]="[{ label: 'Operators', link: '/operators' }, { label: run.operatorName }]"
        />

        <ol class="fl-trail">
          <li class="fl-trail__step">
            <span
              class="fl-disc fl-disc--{{ run.trigger.kind === 'person' ? 'neutral' : 'error' }}"
            >
              <fl-icon [name]="startedBy()" [size]="20" />
            </span>
            <div class="fl-trail__body" data-testid="step-problem">
              <span class="fl-trail__what">{{
                (run.trigger.kind === 'person' ? 'You asked' : 'Problem') + ' · ' + since()
              }}</span>
              <p class="fl-trail__text">{{ run.trigger.title }}</p>
            </div>
          </li>

          <li class="fl-trail__step">
            <span class="fl-disc fl-disc--{{ looking() ? 'progress' : 'neutral' }}">
              <fl-icon
                [name]="looking() ? 'lucideLoaderCircle' : 'lucideSearch'"
                [size]="20"
                [class.is-turning]="looking()"
              />
            </span>
            <div class="fl-trail__body" data-testid="step-looked">
              <span class="fl-trail__what">{{ looking() ? 'Looking' : 'Looked at' }}</span>
              <div class="flex flex-wrap gap-2">
                @for (seen of run.looked; track seen.label) {
                  <span class="fl-can"
                    ><fl-icon [name]="seen.ok ? 'lucideCheck' : 'lucideX'" [size]="14" />{{
                      seen.label
                    }}</span
                  >
                }
              </div>
            </div>
          </li>

          @if (run.conclusion; as conclusion) {
            <li class="fl-trail__step">
              <span class="fl-disc"><fl-icon name="lucideLightbulb" [size]="20" /></span>
              <div class="fl-trail__body" data-testid="step-thinks">
                <span class="fl-trail__what">It thinks</span>
                <p class="fl-trail__text">{{ conclusion.headline }}</p>
                @if (conclusion.advice) {
                  <p class="m-0 text-fl-body-sm text-fl-ink-secondary">{{ conclusion.advice }}</p>
                }
                @if (conclusion.cause) {
                  <details class="fl-more">
                    <summary><fl-icon class="is-chevron" name="lucideChevronRight" />Why</summary>
                    <p class="m-0 text-fl-body-sm text-fl-ink-secondary">{{ conclusion.cause }}</p>
                  </details>
                }
              </div>
            </li>
          }

          @if (request(); as asked) {
            <li class="fl-trail__step">
              <span class="fl-disc fl-disc--{{ waiting() ? 'warning' : 'neutral' }}"
                ><fl-icon name="lucideHand" [size]="20"
              /></span>
              <div class="fl-trail__body" data-testid="step-asked">
                <span class="fl-trail__what">{{ waiting() ? 'Asks you' : 'Asked you' }}</span>
                @if (view(); as view) {
                  <p class="fl-trail__text">{{ view.what }}</p>
                  @if (how(); as how) {
                    <p class="fl-trail__text">{{ how }}</p>
                  }
                  @if (waiting()) {
                    <app-request-lines [view]="view" />
                  }
                }
                @if (problem(); as said) {
                  <fl-alert tone="error" title="That did not work">{{ said }}</fl-alert>
                }
                @if (waiting()) {
                  <div class="fl-answer">
                    <button
                      flButton="primary"
                      type="button"
                      [disabled]="busy()"
                      (click)="answer(decision.ONCE)"
                      data-testid="allow"
                    >
                      <fl-icon name="lucideCheck" />Allow
                    </button>
                    <button
                      flButton
                      type="button"
                      [disabled]="busy()"
                      (click)="answer(decision.DENY)"
                      data-testid="deny"
                    >
                      <fl-icon name="lucideX" />Deny
                    </button>
                  </div>
                  @if (always()) {
                    <details class="fl-more">
                      <summary>
                        <fl-icon class="is-chevron" name="lucideChevronRight" />More
                      </summary>
                      <button
                        flButton
                        type="button"
                        [disabled]="busy()"
                        (click)="answer(decision.ALWAYS)"
                        data-testid="allow-always"
                      >
                        Allow always
                      </button>
                    </details>
                  }
                }
                <a class="fl-link text-fl-caption" [routerLink]="['/agents/requests', asked.id]"
                  >Details</a
                >
              </div>
            </li>
          }

          @if (!looking() && !waiting()) {
            <li class="fl-trail__step">
              <span class="fl-disc fl-disc--{{ result().tone }}">
                <fl-icon
                  [name]="result().icon"
                  [size]="20"
                  [class.is-turning]="result().tone === 'progress'"
                />
              </span>
              <div class="fl-trail__body" data-testid="step-result">
                <span class="fl-trail__what">Result</span>
                <p class="fl-trail__text">{{ result().label }}</p>
                @if (detail()) {
                  <details class="fl-more">
                    <summary>
                      <fl-icon class="is-chevron" name="lucideChevronRight" />Details
                    </summary>
                    <p class="m-0 text-fl-body-sm text-fl-ink-secondary [overflow-wrap:anywhere]">
                      {{ detail() }}
                    </p>
                  </details>
                }
              </div>
            </li>
          }
        </ol>

        <a
          flButton
          [routerLink]="['/apps/applications', run.application.id]"
          data-testid="open-app"
        >
          <fl-icon name="lucidePackage" />Open {{ run.application.name }}
        </a>
        @if (run.conclusion && workspaces().length) {
          <button flButton type="button" (click)="take(run)" data-testid="take-to-workspace">
            <fl-icon name="lucideSquareTerminal" />Work on it in a Workspace
          </button>
        }
      } @else if (state() === 'gone') {
        <fl-empty-state icon="lucideBot" title="Nothing here any more">
          <a flButton="primary" routerLink="/operators">Operators</a>
        </fl-empty-state>
      } @else if (state() === 'unread') {
        <fl-error-state title="Flui did not answer" (retry)="load()" />
      } @else {
        <fl-loading-state [rows]="5" />
      }
    </div>
  `,
})
export class OperatorRunComponent {
  private readonly api = inject(OperatorsService);
  private readonly cycle = inject(AgentCycleService);
  private readonly confirmer = inject(ConfirmService);
  private readonly ownWorkspaces = inject(WorkspacesService);
  private readonly handoff = inject(WorkspaceHandoffService);
  private readonly router = inject(Router);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private id = '';
  private gone = false;

  protected readonly decision = PROPOSAL_DECISION;
  protected readonly run = signal<OperatorRunDto | null>(null);
  protected readonly state = signal<'reading' | 'gone' | 'unread'>('reading');
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly workspaces = signal<WorkspaceDto[]>([]);

  protected readonly request = computed(() => {
    const run = this.run();
    return run && requestOf(run);
  });
  protected readonly waiting = computed(() => {
    const run = this.run();
    return !!run && waitsForYou(run);
  });
  protected readonly looking = computed(() =>
    ['queued', 'running'].includes(this.run()?.status ?? ''),
  );
  protected readonly always = computed(() => {
    const request = this.request();
    return !!request && offersAlways(request);
  });
  protected readonly startedBy = computed(
    () => WATCH_ICONS[this.run()?.trigger.kind ?? ''] ?? 'lucideTriangleAlert',
  );
  protected readonly since = computed(() => formatTimeSince(this.run()?.createdAt ?? ''));
  protected readonly result = computed(() => resultOf(this.run()!));
  protected readonly detail = computed(() => {
    const request = this.request();
    return request ? outcomeOf(request).detail : null;
  });
  protected readonly view = computed(() => {
    const request = this.request();
    return request && requestInView(request);
  });
  /** Whole once answered, when no line beside it says where it went any more. */
  protected readonly how = computed(() => {
    const request = this.request();
    if (!request) return null;
    return (this.waiting() ? this.view() : sentenceParts(request))?.how ?? null;
  });

  constructor() {
    this.ownWorkspaces
      .workspacesControllerList()
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(),
      )
      .subscribe((mine) => this.workspaces.set(mine.filter((w) => !w.blocked)));
    whenBack(() => this.load());
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.timer);
    });
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.id = params.get('id') ?? '';
        this.run.set(null);
        void this.load();
      });
  }

  protected async load(): Promise<void> {
    clearTimeout(this.timer);
    const id = this.id;
    try {
      const run = await firstValueFrom(this.api.operatorsControllerOneRun(id));
      if (id !== this.id || this.gone) return;
      this.run.set(run);
      if (isGoingOn(run)) this.timer = setTimeout(() => void this.load(), LOOK_AGAIN_MS);
    } catch (error) {
      if (id !== this.id || this.gone) return;
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 404 || status === 400) {
        this.run.set(null);
        this.state.set('gone');
      } else if (this.run()) {
        this.timer = setTimeout(() => void this.load(), LOOK_AGAIN_MS * 3);
      } else this.state.set('unread');
    }
  }

  /** Carried to the terminal, where the person pastes it: nothing is typed for them. */
  protected take(run: OperatorRunDto): Promise<boolean> {
    this.handoff.carry(handoffOf(run));
    const [only, ...more] = this.workspaces();
    return this.router.navigate(
      more.length ? ['/workspaces'] : ['/workspaces', only.id, 'terminal'],
    );
  }

  protected async answer(decision: ProposalDecision): Promise<void> {
    const request = this.request();
    if (!request) return;
    const risk = riskOf(request, decision, []);
    if (risk && !(await this.confirmer.confirm(risk))) return;
    this.busy.set(true);
    this.problem.set(null);
    try {
      await firstValueFrom(this.cycle.decide(request.id, decision, risk?.typeToConfirm));
    } catch (error) {
      this.problem.set(saidBy(error));
    }
    await this.load();
    this.busy.set(false);
  }
}
