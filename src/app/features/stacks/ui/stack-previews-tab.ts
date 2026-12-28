import { Component, computed, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { ClusterService } from '../../service/cluster.service';
import { ActingName } from '../data/acting-name';
import { SWITCHES, detailsOf } from '../data/previews-draft';
import { NEVER_BACKED_UP, placeText, workflowState } from '../data/previews-view';
import { PreviewsStore } from '../data/previews.store';
import { editPreviewsLink, stackQuery } from '../data/stack-links';
import { ForkPreviewsPanel } from './fork-previews-panel';
import { PreviewRequestDialogs } from './preview-request-dialog';
import { PreviewRequests } from './preview-requests';

@Component({
  selector: 'app-stack-previews-tab',
  imports: [
    FlAlert,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlPanel,
    FlStatus,
    ForkPreviewsPanel,
    PreviewRequests,
    RouterLink,
  ],
  providers: [PreviewsStore, PreviewRequestDialogs],
  template: `
    @switch (store.state()) {
      @case ('loading') {
        <fl-panel><fl-loading-state [rows]="4" /></fl-panel>
      }
      @case ('error') {
        <fl-panel>
          <fl-error-state
            title="Could not load the previews"
            [reason]="store.errorText()"
            (retry)="store.refresh()"
          />
        </fl-panel>
      }
      @case ('too-old') {
        <fl-panel>
          <fl-empty-state title="No previews here yet" [body]="store.errorText()!" />
        </fl-panel>
      }
      @case ('unavailable') {
        <fl-panel>
          <fl-empty-state
            title="No previews here"
            body="Only a stack you grouped yourself can preview pull requests."
          />
        </fl-panel>
      }
      @default {
        @let now = store.now()!;
        @let stack = store.stack()!;
        @if (now.problem; as problem) {
          <fl-alert tone="error" title="The previews need attention" data-testid="previews-problem">
            {{ problem }}
          </fl-alert>
        }
        @if (store.untouched()) {
          <fl-panel>
            <fl-empty-state
              title="Previews are off"
              body="Flui can make a temporary copy of this stack for each pull request, without its data, and remove it when the pull request is closed."
            >
              @if (store.mayChange()) {
                <a
                  flButton="primary"
                  [routerLink]="edit(stack.id)"
                  [queryParams]="query(stack.projectId)"
                  data-testid="change-previews"
                  >Set up previews</a
                >
              }
            </fl-empty-state>
          </fl-panel>
        } @else {
          <app-preview-requests />
          <fl-panel title="What Flui does by itself">
            @if (store.mayChange()) {
              <a
                panelActions
                flButton
                size="sm"
                [routerLink]="edit(stack.id)"
                [queryParams]="query(stack.projectId)"
                data-testid="change-previews"
                >Change</a
              >
            }
            <ul class="flex flex-col gap-1.5 text-fl-body" data-testid="preview-switches">
              @for (item of switches(); track item.key) {
                <li class="flex flex-wrap items-center justify-between gap-x-4">
                  <span>{{ item.label }}</span>
                  <fl-status
                    [tone]="item.on ? 'success' : 'neutral'"
                    [label]="item.on ? 'On' : 'Off'"
                  />
                </li>
              }
            </ul>
            <p class="mt-3 text-fl-body-sm text-fl-ink-muted" data-testid="preview-place">
              {{ place() }} {{ details() }} {{ acting() }}
            </p>
          </fl-panel>
        }
        @if (!store.untouched() && now.forks !== undefined) {
          <app-fork-previews-panel />
        }
        @if (!store.untouched() || cannot()) {
          <fl-panel title="Components" [count]="now.components.length" [flush]="true">
            <ul class="divide-y divide-fl-border-subtle text-fl-body">
              @for (item of now.components; track item.applicationId) {
                <li
                  class="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 px-4 py-2.5"
                  data-testid="preview-component"
                >
                  <span class="flex min-w-0 flex-1 basis-60 flex-col">
                    <span class="font-medium">{{ item.component }}</span>
                    @if (item.repository) {
                      <span class="text-fl-body-sm break-all text-fl-ink-muted">{{
                        item.repository
                      }}</span>
                    }
                    @if (item.reason) {
                      <span class="text-fl-body-sm text-fl-ink-muted">{{ item.reason }}</span>
                    }
                  </span>
                  <fl-status [tone]="workflow(item).tone" [label]="workflow(item).label" />
                </li>
              }
            </ul>
          </fl-panel>
        }
      }
    }
  `,
  host: { class: 'fl-stack' },
})
export class StackPreviewsTab {
  protected readonly store = inject(PreviewsStore);
  private readonly clusters = inject(ClusterService);
  private readonly acts = inject(ActingName);

  protected readonly switches = computed(() =>
    SWITCHES.map(({ key, label }) => ({ key, label, on: !!this.store.now()?.[key] })),
  );
  protected readonly details = computed(() => {
    const now = this.store.now()!;
    return `${detailsOf(now)} ${now.lastBackup ? NEVER_BACKED_UP : ''}`.trim();
  });
  protected readonly place = computed(() =>
    placeText(
      this.store.now()!,
      (id) => this.clusters.clusters().find((cluster) => cluster.id === id)?.name,
    ),
  );
  protected readonly acting = computed(() => {
    const { actsAs } = this.store.now()!;
    return actsAs && this.store.on() ? `Done ${this.acts.of(actsAs)}.` : '';
  });
  /** Nothing in this stack can be set up, and each component says why. */
  protected readonly cannot = computed(() => {
    const components = this.store.now()?.components ?? [];
    return components.length > 0 && components.every((c) => c.workflow === 'not_possible');
  });
  protected readonly workflow = workflowState;
  protected readonly edit = editPreviewsLink;
  protected readonly query = stackQuery;

  constructor() {
    effect(() => {
      const actsAs = this.store.now()?.actsAs;
      if (actsAs && !this.acts.isMe(actsAs)) this.acts.look();
    });
  }
}
