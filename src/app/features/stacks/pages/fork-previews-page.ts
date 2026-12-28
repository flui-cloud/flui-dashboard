import { Component, computed, effect, inject, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../shared/services/toast.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { CopiedStackStore } from '../data/copied-stack.store';
import { forkClusters } from '../data/fork-clusters';
import { ForkPreviewsStore } from '../data/fork-previews.store';
import { needsAHand } from '../data/previews-view';
import { previewsLink, stackLink, stackQuery } from '../data/stack-links';
import { DeliveryChoice } from '../ui/delivery-choice';
import { ForkPreviewsPlan } from '../ui/fork-previews-plan';
import { PreviewsSaved } from '../ui/previews-saved';

@Component({
  selector: 'app-fork-previews-page',
  imports: [
    DeliveryChoice,
    FlAlert,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlField,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    ForkPreviewsPlan,
    PreviewsSaved,
    RouterLink,
  ],
  providers: [CopiedStackStore, ForkPreviewsStore],
  template: `
    <div class="fl-page">
      <fl-page-header title="Pull requests from forks" [breadcrumb]="breadcrumb()">
        <span headerMeta>Whoever can open a pull request would run code of their own here.</span>
      </fl-page-header>

      @if (!known()) {
        <fl-panel><fl-loading-state [rows]="6" /></fl-panel>
      } @else if (!isAdmin()) {
        <fl-panel>
          <fl-empty-state
            title="Only an administrator can allow them"
            body="Ask an administrator of Flui to decide for this stack."
          >
            <a flButton [routerLink]="back()" [queryParams]="query()">Back to the previews</a>
          </fl-empty-state>
        </fl-panel>
      } @else if (store.masked()) {
        <fl-panel>
          <fl-empty-state
            title="Mask mode is on"
            body="Names are hidden, so what is said here cannot be judged. Turn it off to go on."
          />
        </fl-panel>
      } @else if (store.saved(); as saved) {
        <app-previews-saved [saved]="saved" />
        <div class="flex justify-end">
          <a flButton="primary" [routerLink]="back()" [queryParams]="query()">Go to the previews</a>
        </div>
      } @else if (source.state() === 'loading' || (!store.read() && !failed())) {
        <fl-panel><fl-loading-state [rows]="6" /></fl-panel>
      } @else if (!store.read()) {
        <fl-panel>
          <fl-error-state title="Could not load this page" [reason]="failed()" (retry)="load()" />
        </fl-panel>
      } @else if (store.read()!.forks === undefined) {
        <fl-panel>
          <fl-empty-state
            title="Not here yet"
            body="This Flui cannot run pull requests from forks. Update it to use this."
          />
        </fl-panel>
      } @else {
        <fl-panel>
          @if (clusters().length) {
            <fl-field
              label="The only cluster they run on"
              for="fork-cluster"
              hint="Never the cluster of the stack, nor the one Flui runs on."
            >
              <span class="fl-select-wrap md:max-w-md">
                <select
                  id="fork-cluster"
                  class="fl-select"
                  [disabled]="store.saving()"
                  (change)="store.choose($any($event.target).value)"
                >
                  <option value="" [selected]="!store.clusterId()">Choose a cluster</option>
                  @for (cluster of clusters(); track cluster.id) {
                    <option [value]="cluster.id" [selected]="cluster.id === store.clusterId()">
                      {{ cluster.name }}
                    </option>
                  }
                </select>
              </span>
            </fl-field>
          } @else {
            <fl-empty-state
              title="There is no other cluster"
              body="They never run on the cluster of the stack, nor on the one Flui runs on. Add another cluster first."
            />
          }
        </fl-panel>

        @if (store.planning()) {
          <fl-panel><fl-loading-state [rows]="6" /></fl-panel>
        } @else if (store.plan(); as plan) {
          <app-fork-previews-plan [plan]="plan" />
          @if (!plan.blocked.length) {
            @if (plan.adds.length) {
              <app-delivery-choice [(delivery)]="store.delivery" />
            }
            <label class="fl-check items-start">
              <input
                type="checkbox"
                [checked]="store.agreed()"
                (change)="store.agreed.set($any($event.target).checked)"
                data-testid="agree-forks"
              />
              <span
                >I have read what Flui does not protect from. Run code from forks on
                {{ plan.clusterName ?? 'this cluster' }}, in my name.</span
              >
            </label>
          }
        }
        @if (store.overtaken()) {
          <fl-alert
            tone="warning"
            title="Somebody changed this while the page was open"
            data-testid="forks-overtaken"
          >
            Nothing was saved. Load what is there now, then decide again.
            <button alertActions flButton size="sm" type="button" (click)="load()">
              Load it again
            </button>
          </fl-alert>
        }
        @if (store.error(); as message) {
          <fl-alert tone="error" title="It did not work" data-testid="forks-error">
            {{ message }}
          </fl-alert>
        }
        <div class="flex flex-wrap items-center justify-end gap-3">
          <a flButton="ghost" [routerLink]="back()" [queryParams]="query()">Cancel</a>
          <button
            flButton="primary"
            type="button"
            [disabled]="!store.maySave()"
            (click)="save()"
            data-testid="save-forks"
          >
            {{ store.saving() ? 'Saving…' : 'Allow them' }}
          </button>
        </div>
      }
    </div>
  `,
})
export class ForkPreviewsPage {
  protected readonly source = inject(CopiedStackStore);
  protected readonly store = inject(ForkPreviewsStore);
  private readonly permissions = inject(PermissionService);
  protected readonly isAdmin = this.permissions.isAdmin;
  protected readonly known = this.permissions.loaded;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly clusters = computed(() =>
    forkClusters(this.source.clusters(), this.source.stack()?.clusterId),
  );
  protected readonly failed = computed(() => this.source.errorText() ?? this.store.error());
  private readonly stackId = this.route.snapshot.paramMap.get('id') ?? '';
  protected readonly back = computed(() => previewsLink(this.stackId));
  protected readonly query = computed(() =>
    stackQuery(this.source.stack()?.projectId ?? this.route.snapshot.queryParamMap.get('project')),
  );
  protected readonly breadcrumb = computed(() => {
    const stack = this.source.stack();
    return [
      { label: 'Applications', link: '/apps/applications' },
      ...(stack
        ? [{ label: stack.name, link: stackLink(stack.id).join('/'), query: this.query() }]
        : []),
      { label: 'Pull requests from forks' },
    ];
  });

  constructor() {
    effect(() => {
      if (this.isAdmin()) untracked(() => void this.load());
    });
  }

  protected async load(): Promise<void> {
    const project = this.route.snapshot.queryParamMap.get('project');
    const stack = await this.source.open(this.stackId, project);
    if (stack) await this.store.open(stack);
  }

  protected async save(): Promise<void> {
    if (!(await this.store.save()) || needsAHand(this.store.saved()!)) return;
    this.toast.showSuccess('Pull requests from forks are allowed');
    await this.router.navigate(this.back(), { queryParams: this.query() });
  }
}
