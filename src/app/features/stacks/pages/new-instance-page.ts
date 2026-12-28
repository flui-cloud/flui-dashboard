import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../shared/services/toast.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { CopiedStackStore } from '../data/copied-stack.store';
import {
  CopiesService,
  InstancePlan,
  InstanceRequest,
  InstanceWithDataPlan,
} from '../data/copies.service';
import { CopyChoices } from '../data/copy-draft';
import { CopyDraftStore } from '../data/copy-draft.store';
import { CopyAct, Problem, isOutdated, planErrorText, problemOf } from '../data/copy-errors';
import {
  ALWAYS_CLOSED,
  AccessRequest,
  InstanceAccessDraft,
  accessShown,
  closedBecause,
} from '../data/instance-access.store';
import { InstanceAttempt } from '../data/instance-attempt';
import { durationText, lifetimes, moment } from '../data/instance-view';
import { RealDataConfirmation, RealDataDraft } from '../data/real-data-draft';
import { isUnanswered } from '../data/stack-errors';
import type { StackDetail } from '../data/stacks.service';
import { instanceLink, instancesLink, stackLink, stackQuery } from '../data/stack-links';
import { CopyDataSource } from '../ui/copy-data-source';
import { CopyPlanView } from '../ui/copy-plan';
import { CopySharedEditor } from '../ui/copy-shared-editor';
import { CopyUnavailable } from '../ui/copy-unavailable';
import { CopyVersionsEditor } from '../ui/copy-versions-editor';
import { InstanceAccess } from '../ui/instance-access';
import { RealDataConfirm } from '../ui/real-data-confirm';
import { RealDataPlanView } from '../ui/real-data-plan';
import { STOP_AND_COPY } from '../ui/stop-original';

const HOUR = 3_600_000;
/** The longest life counts from when the API makes it, by its own clock. */
const MARGIN = 60_000;
const MAY_BE_THERE =
  'The instance may have been created, or still be on its way. Look at the instances of this stack first.';

@Component({
  selector: 'app-new-instance-page',
  imports: [
    RouterLink,
    CopyDataSource,
    CopyPlanView,
    CopySharedEditor,
    CopyUnavailable,
    CopyVersionsEditor,
    FlAlert,
    FlButton,
    FlField,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    InstanceAccess,
    RealDataConfirm,
    RealDataPlanView,
  ],
  providers: [CopiedStackStore, CopyDraftStore, InstanceAccessDraft, RealDataDraft],
  template: `
    <div class="fl-page">
      <fl-page-header title="Create a temporary instance" [breadcrumb]="breadcrumb()">
        <span headerMeta> A copy of the stack, to try something. It goes away by itself. </span>
      </fl-page-header>

      @if (source.state() !== 'ready' || !source.mayCopy() || draft.masked()) {
        <app-copy-unavailable [masked]="draft.masked()" (retry)="load()" />
      } @else {
        <fl-panel>
          <div class="grid gap-4 md:grid-cols-2">
            <fl-field label="It lasts" for="instance-hours" [hint]="hoursHint()">
              <span class="fl-select-wrap">
                <select
                  id="instance-hours"
                  class="fl-select"
                  [disabled]="creating()"
                  (change)="lasts(valueOf($event))"
                >
                  @for (option of hourOptions(); track option) {
                    <option [value]="option" [selected]="option === hours()">
                      {{ duration(option) }}
                    </option>
                  }
                </select>
              </span>
            </fl-field>
            @if (source.clusters().length > 1) {
              <fl-field label="Cluster" for="instance-cluster">
                <span class="fl-select-wrap">
                  <select
                    id="instance-cluster"
                    class="fl-select"
                    [disabled]="creating()"
                    (change)="goesToCluster(valueOf($event))"
                  >
                    @for (cluster of source.clusters(); track cluster.id) {
                      <option [value]="cluster.id" [selected]="cluster.id === clusterId()">
                        {{ cluster.name }}
                      </option>
                    }
                  </select>
                </span>
              </fl-field>
            }
          </div>
        </fl-panel>

        <app-copy-data-source
          [withData]="withData()"
          [disabled]="creating()"
          (withDataChange)="setWithData($event)"
        />
        @if (plan(); as shown) {
          @if (shown.network) {
            <app-instance-access
              [plan]="shown"
              [defaults]="source.stack()!.instanceDefaults"
              [withData]="withData()"
              [disabled]="creating()"
              (changed)="draft.replan()"
            />
          }
        }

        @if (source.versioned().length) {
          <fl-panel title="Versions" [flush]="true">
            <p class="px-4 pt-3 pb-1 text-fl-body-sm text-fl-ink-muted">
              Only versions already built can be used.
            </p>
            <app-copy-versions-editor
              [components]="source.versioned()"
              [choices]="draft.versions()"
              [disabled]="creating()"
              (chosen)="draft.setVersion($event.component, $event.choice)"
            />
          </fl-panel>
        }
        <app-copy-shared-editor [stack]="source.stack()!" />

        @if (draft.error(); as message) {
          <fl-alert tone="error" title="Could not check this instance">
            {{ message }}
            <button alertActions flButton size="sm" type="button" (click)="draft.replan()">
              Try again
            </button>
          </fl-alert>
        } @else if (plan(); as shown) {
          @if (realPlan(); as real) {
            <app-real-data-plan [plan]="real" [disabled]="creating()" (changed)="draft.replan()" />
          }
          <app-copy-plan [plan]="shown" />
          @if (realPlan(); as real) {
            @if (shown.possible) {
              <fl-panel title="Confirm the copy of real data">
                <app-real-data-confirm [plan]="real" [disabled]="creating()" />
              </fl-panel>
            }
          }
        } @else {
          <fl-panel><fl-loading-state [rows]="5" /></fl-panel>
        }
        @if (problem(); as wrong) {
          <fl-alert tone="error" [title]="wrong.title" data-testid="not-created">
            {{ wrong.text }}
            @if (wrong.unanswered) {
              <a
                alertActions
                flButton
                size="sm"
                [routerLink]="back(source.stack()!.id)"
                [queryParams]="query(source.stack()!.projectId)"
                >See the instances</a
              >
            }
          </fl-alert>
        }
        <div class="flex flex-wrap items-center justify-end gap-3">
          @if (plan(); as shown) {
            <span class="text-fl-body-sm text-fl-ink-muted" role="status">
              {{ draft.planning() ? 'Checking…' : 'It goes away on ' + when(shown.expiresAt) }}
            </span>
          }
          <a
            flButton="ghost"
            [routerLink]="back(source.stack()!.id)"
            [queryParams]="query(source.stack()!.projectId)"
            >Cancel</a
          >
          <button
            [flButton]="stops() ? 'danger' : 'primary'"
            type="button"
            [disabled]="!mayCreate() || creating()"
            (click)="create()"
            data-testid="create-instance"
          >
            {{ creating() ? 'Creating…' : stops() ? stopLabel : 'Create instance' }}
          </button>
        </div>
      }
    </div>
  `,
})
export class NewInstancePage {
  protected readonly source = inject(CopiedStackStore);
  protected readonly draft = inject(CopyDraftStore);
  private readonly copies = inject(CopiesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly creating = signal(false);
  protected readonly problem = signal<(Problem & { unanswered: boolean }) | null>(null);
  private readonly attempt = new InstanceAttempt();
  private readonly chosenHours = signal<number | null>(null);

  protected readonly withData = signal(false);
  protected readonly real = inject(RealDataDraft);
  private readonly access = inject(InstanceAccessDraft);

  protected readonly plan = computed(
    () => this.draft.plan() as (InstancePlan & Partial<InstanceWithDataPlan>) | null,
  );
  protected readonly realPlan = computed(() =>
    this.withData() ? (this.plan()?.realData ?? null) : null,
  );
  protected readonly stops = computed(() => this.real.stops(this.realPlan()));
  protected readonly stopLabel = STOP_AND_COPY;
  private readonly locked = computed(
    () => this.withData() || (!!this.plan() && !!closedBecause(this.plan()!)),
  );
  protected readonly mayCreate = computed(
    () =>
      this.draft.mayMake() &&
      (this.locked() || !this.access.unfinished()) &&
      (!this.withData() || !!this.real.confirmation(this.realPlan())),
  );
  protected readonly clusterId = computed(
    () => this.draft.clusterId() ?? this.source.stack()?.clusterId,
  );
  private readonly saidHours = computed(() => this.source.stack()?.instanceDefaults?.hours);
  private readonly mostHours = computed(() => this.plan()?.limits.maxHours ?? 72);
  private readonly wantedHours = computed(() => this.chosenHours() ?? this.saidHours() ?? 72);
  protected readonly hours = computed(() => Math.min(this.wantedHours(), this.mostHours()));
  private readonly usualHours = computed(() => Math.min(this.saidHours() ?? 72, this.mostHours()));
  protected readonly hourOptions = computed(() => lifetimes(this.mostHours(), this.usualHours()));
  protected readonly hoursHint = computed(() =>
    this.chosenHours() === null && this.saidHours() === this.hours()
      ? 'What this stack says.'
      : undefined,
  );
  protected readonly breadcrumb = computed(() => {
    const stack = this.source.stack();
    return [
      { label: 'Applications', link: '/apps/applications' },
      ...(stack ? [{ label: stack.name, link: stackLink(stack.id).join('/') }] : []),
      { label: 'Create a temporary instance' },
    ];
  });

  protected readonly duration = durationText;
  protected readonly when = moment;
  protected readonly back = instancesLink;
  protected readonly query = stackQuery;

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    const { paramMap, queryParamMap } = this.route.snapshot;
    const stack = await this.source.open(paramMap.get('id') ?? '', queryParamMap.get('project'));
    if (!stack || !this.source.mayCopy()) return;
    this.draft.start(
      (choices) => this.planned(stack, choices),
      (error) => planErrorText(error, this.doing()),
    );
  }

  /** What the API could only refuse is asked again without it. The choice stays, for when it counts again. */
  private async planned(stack: StackDetail, choices: CopyChoices): Promise<InstancePlan> {
    const ask = (hours: number, access: AccessRequest): Promise<InstancePlan> => {
      const request = { ...choices, ...lasting(hours), ...access };
      return this.withData()
        ? this.real.plan(
            (chosen) => this.copies.planInstanceWithData(stack, { ...request, ...chosen }),
            ({ realData }) => realData,
          )
        : this.copies.planInstance(stack, request);
    };
    const access = this.withData() ? {} : this.access.request();
    const wanted = this.wantedHours();
    const plan = await ask(wanted, access);
    const most = plan.limits.maxHours;
    const locked = !!closedBecause(plan) && Object.keys(access).length > 0;
    return wanted > most || locked ? ask(Math.min(wanted, most), locked ? {} : access) : plan;
  }

  protected goesToCluster(clusterId: string): void {
    this.real.moved();
    this.draft.setCluster(clusterId);
  }

  protected setWithData(withData: boolean): void {
    this.withData.set(withData);
    this.real.forget();
    void this.draft.replan();
  }

  protected lasts(hours: string): void {
    this.chosenHours.set(Number(hours));
    void this.draft.replan();
  }

  protected async create(): Promise<void> {
    const stack = this.source.stack();
    if (!stack || !this.mayCreate() || this.creating()) return;
    this.creating.set(true);
    this.problem.set(null);
    try {
      const choices = this.draft.choices();
      const said = this.withData() ? this.real.confirmation(this.realPlan()) : null;
      const request = this.keyed(choices, said);
      const made = said
        ? await this.copies.createInstanceWithData(stack, {
            ...request,
            ...said,
          })
        : await this.copies.createInstance(stack, request);
      if (made.created) {
        const title = `${made.name} is being prepared`;
        const message = made.notes.join(' ');
        this.toast.showSuccess(message ? { title, message } : title);
      } else {
        this.toast.showInfo({
          title: `${made.name} was there already`,
          message: 'It was asked for before, so nothing new was made.',
        });
      }
      await this.router.navigate(instanceLink(made.id), {
        queryParams: stackQuery(stack.projectId),
      });
    } catch (error) {
      const unanswered = isUnanswered(error);
      const { title, text } = problemOf(error, this.doing(), 'The instance was not created');
      this.problem.set({
        title,
        text: unanswered ? MAY_BE_THERE : text,
        unanswered,
      });
      this.real.forget();
      if (isOutdated(error)) void this.draft.replan();
    } finally {
      this.creating.set(false);
    }
  }

  private doing(): CopyAct {
    return this.withData() ? 'copy-data' : 'create';
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  private accessOf(plan: InstancePlan): AccessRequest {
    if (plan.network && this.locked()) return ALWAYS_CLOSED;
    const chosen = this.access.request().network ?? this.source.stack()?.instanceDefaults?.network;
    return accessShown(plan, !!chosen);
  }

  /** The one of a pull request has a key of its own, which the API gives it. */
  private keyed(choices: CopyChoices, said: RealDataConfirmation | null): InstanceRequest {
    const plan = this.plan()!;
    const access = this.accessOf(plan);
    const hours = this.hours();
    const request = { ...choices, expiresAt: plan.expiresAt, ...access };
    if (choices.versions?.some((v) => v.from === 'pull_request')) return request;
    const asked = { choices, access, said, hours, withData: this.withData() };
    return { ...request, originKey: this.attempt.keyFor(asked) };
  }
}

const lasting = (hours: number): Pick<InstanceRequest, 'expiresAt'> => ({
  expiresAt: new Date(Date.now() + hours * HOUR - MARGIN).toISOString(),
});
