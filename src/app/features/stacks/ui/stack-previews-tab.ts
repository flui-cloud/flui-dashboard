import { Component, computed, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { ActingName } from '../data/acting-name';
import { NEVER_BACKED_UP, workflowState } from '../data/previews-view';
import { PreviewsStore } from '../data/previews.store';
import { editPreviewsLink, stackQuery } from '../data/stack-links';
import { ForkPreviewsPanel } from './fork-previews-panel';
import { PreviewRequestDialogs } from './preview-request-dialog';
import { PreviewRequests } from './preview-requests';
import { PreviewRules } from './preview-rules';
import { Said } from './said';

@Component({
  selector: 'app-stack-previews-tab',
  imports: [
    FlAlert,
    FlButton,
    FlDetails,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlPanel,
    FlStatus,
    ForkPreviewsPanel,
    PreviewRequests,
    PreviewRules,
    RouterLink,
    Said,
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
            <app-said [text]="problem" />
          </fl-alert>
        }
        @if (store.untouched()) {
          <fl-panel>
            <fl-empty-state
              title="Previews are off"
              body="Get a temporary copy of this stack for each pull request."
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
          <fl-panel title="For each pull request">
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
            @if (store.on()) {
              <app-preview-rules [settings]="now" data-testid="preview-rules" />
              @if (now.lastBackup) {
                <fl-details
                  class="mt-3"
                  label="Some go without a backup"
                  about="when they are removed"
                  [items]="[neverBackedUp]"
                />
              }
              @if (acting(); as whose) {
                <p class="mt-3 text-fl-body-sm text-fl-ink-muted">{{ whose }}</p>
              }
            } @else {
              <fl-status tone="neutral" label="Nothing by itself" />
            }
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
                      <fl-details label="Why" [about]="item.component" [items]="[item.reason]" />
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
  private readonly acts = inject(ActingName);

  protected readonly neverBackedUp = NEVER_BACKED_UP;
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
