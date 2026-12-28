import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProjectsService } from '../../service/projects.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { CopiedStackStore } from '../data/copied-stack.store';
import { ClonePlan, CloneRequest, CloneWithDataPlan, CopiesService } from '../data/copies.service';
import { CopyChoices } from '../data/copy-draft';
import { CopyDraftStore } from '../data/copy-draft.store';
import {
  CopyAct,
  Problem,
  isNameTaken,
  isOutdated,
  planErrorText,
  problemOf,
} from '../data/copy-errors';
import { isUnanswered } from '../data/stack-errors';
import { RealDataDraft } from '../data/real-data-draft';
import { stackLink, stackQuery } from '../data/stack-links';
import { CopyDataSource } from '../ui/copy-data-source';
import { CopyPlanView } from '../ui/copy-plan';
import { CopySharedEditor } from '../ui/copy-shared-editor';
import { CopyUnavailable } from '../ui/copy-unavailable';
import { CopyVersionsEditor } from '../ui/copy-versions-editor';
import { RealDataConfirm } from '../ui/real-data-confirm';
import { RealDataPlanView } from '../ui/real-data-plan';
import { STOP_AND_COPY } from '../ui/stop-original';

@Component({
  selector: 'app-clone-stack-page',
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
    RealDataConfirm,
    RealDataPlanView,
  ],
  providers: [CopiedStackStore, CopyDraftStore, RealDataDraft],
  template: `
    <div class="fl-page">
      <fl-page-header title="Make a permanent copy" [breadcrumb]="breadcrumb()">
        <span headerMeta>
          A stack of its own,
          {{ withData() ? 'with data of the original' : 'without the data of the original' }}. It
          stays until you delete it.
        </span>
      </fl-page-header>

      @if (source.state() !== 'ready' || !source.mayCopy() || draft.masked()) {
        <app-copy-unavailable [masked]="draft.masked()" (retry)="load()" />
      } @else {
        <fl-panel>
          <div class="grid gap-4 md:grid-cols-3">
            <fl-field label="Name of the new stack" for="clone-name">
              <div class="fl-input">
                <input
                  id="clone-name"
                  autocomplete="off"
                  maxlength="100"
                  [disabled]="creating()"
                  [value]="name()"
                  (input)="name.set(valueOf($event))"
                  (change)="draft.replan()"
                />
              </div>
            </fl-field>
            <fl-field label="Project" for="clone-project">
              <span class="fl-select-wrap">
                <select
                  id="clone-project"
                  class="fl-select"
                  [disabled]="creating()"
                  (change)="goesTo(valueOf($event))"
                >
                  @for (project of projects(); track project.id) {
                    <option [value]="project.id" [selected]="project.id === projectId()">
                      {{ project.name }}
                    </option>
                  }
                </select>
              </span>
            </fl-field>
            <fl-field label="Cluster" for="clone-cluster">
              <span class="fl-select-wrap">
                <select
                  id="clone-cluster"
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
          </div>
        </fl-panel>

        <app-copy-data-source
          [withData]="withData()"
          [disabled]="creating()"
          (withDataChange)="setWithData($event)"
        />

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
          <fl-alert tone="error" title="Could not check this copy">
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
                <app-real-data-confirm
                  [plan]="real"
                  [permanent]="true"
                  [reachesOriginal]="shown.reachesOriginal"
                  [disabled]="creating()"
                />
              </fl-panel>
            }
          }
        } @else {
          <fl-panel><fl-loading-state [rows]="5" /></fl-panel>
        }
        @if (problem(); as wrong) {
          <fl-alert tone="error" [title]="wrong.title" data-testid="not-started">{{
            wrong.text
          }}</fl-alert>
        }
        <div class="flex flex-wrap items-center justify-end gap-3">
          @if (draft.planning()) {
            <span class="text-fl-body-sm text-fl-ink-muted" role="status">Checking…</span>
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
            data-testid="create-clone"
          >
            {{ creating() ? 'Starting…' : stops() ? stopLabel : 'Make the copy' }}
          </button>
        </div>
      }
    </div>
  `,
})
export class CloneStackPage {
  protected readonly source = inject(CopiedStackStore);
  protected readonly draft = inject(CopyDraftStore);
  private readonly copies = inject(CopiesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly creating = signal(false);
  protected readonly problem = signal<Problem | null>(null);
  /** The name of a copy that was asked for, and of which Flui never answered. */
  private maybeThere: string | null = null;
  protected readonly name = signal('');
  private readonly chosenProject = signal<string | null>(null);

  protected readonly withData = signal(false);
  private readonly real = inject(RealDataDraft);

  protected readonly plan = computed(
    () => this.draft.plan() as (ClonePlan & Partial<CloneWithDataPlan>) | null,
  );
  protected readonly realPlan = computed(() =>
    this.withData() ? (this.plan()?.realData ?? null) : null,
  );
  protected readonly stops = computed(() => this.real.stops(this.realPlan()));
  protected readonly stopLabel = STOP_AND_COPY;
  protected readonly mayCreate = computed(
    () =>
      this.draft.mayMake() &&
      !!this.name().trim() &&
      (!this.withData() || !!this.real.confirmation(this.realPlan())),
  );
  protected readonly projects = inject(ProjectsService).projects;
  protected readonly projectId = computed(
    () => this.chosenProject() ?? this.source.stack()?.projectId,
  );
  protected readonly clusterId = computed(
    () => this.draft.clusterId() ?? this.source.stack()?.clusterId,
  );
  protected readonly breadcrumb = computed(() => {
    const stack = this.source.stack();
    return [
      { label: 'Applications', link: '/apps/applications' },
      ...(stack ? [{ label: stack.name, link: stackLink(stack.id).join('/') }] : []),
      { label: 'Make a permanent copy' },
    ];
  });

  protected readonly back = stackLink;
  protected readonly query = stackQuery;

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    const { paramMap, queryParamMap } = this.route.snapshot;
    const stack = await this.source.open(paramMap.get('id') ?? '', queryParamMap.get('project'));
    if (!stack || !this.source.mayCopy()) return;
    this.name.set(`${stack.name} copy`);
    this.draft.start(
      (choices) => {
        const request = this.request(choices);
        return this.withData()
          ? this.real.plan(
              (chosen) => this.copies.planCloneWithData(stack, { ...request, ...chosen }),
              ({ realData }) => realData,
            )
          : this.copies.planClone(stack, request);
      },
      (error) => planErrorText(error, this.doing()),
    );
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

  protected goesTo(projectId: string): void {
    this.chosenProject.set(projectId);
    void this.draft.replan();
  }

  protected async create(): Promise<void> {
    const stack = this.source.stack();
    if (!stack || !this.mayCreate() || this.creating()) return;
    this.creating.set(true);
    this.problem.set(null);
    try {
      const request = this.request(this.draft.choices());
      const said = this.withData() ? this.real.confirmation(this.realPlan()) : null;
      const made = said
        ? await this.copies.cloneWithData(stack, { ...request, ...said })
        : await this.copies.clone(stack, request);
      await this.router.navigate(stackLink(made.stackId), {
        queryParams: stackQuery(made.projectId),
      });
    } catch (error) {
      this.problem.set(this.wentWrong(error));
      this.real.forget();
      if (isOutdated(error)) void this.draft.replan();
    } finally {
      this.creating.set(false);
    }
  }

  private doing(): CopyAct {
    return this.withData() ? 'copy-data' : 'create';
  }

  /** No two stacks of a project have the same name, so asking again never makes a second copy. */
  private wentWrong(error: unknown): Problem {
    const problem = problemOf(error, this.doing(), 'The copy was not started');
    const name = this.name().trim();
    if (isUnanswered(error)) {
      this.maybeThere = name;
      return {
        ...problem,
        text: `${name} may have been started, or still be on its way. Look for it in the applications first.`,
      };
    }
    return isNameTaken(error) && name === this.maybeThere
      ? {
          title: `${name} is there already`,
          text: 'It may be the copy you asked for before, when Flui did not answer. Look for it in the applications, or choose another name to make one more.',
        }
      : problem;
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLSelectElement | HTMLInputElement).value;
  }

  private request(choices: CopyChoices): CloneRequest {
    return { ...choices, name: this.name().trim(), projectId: this.projectId() };
  }
}
