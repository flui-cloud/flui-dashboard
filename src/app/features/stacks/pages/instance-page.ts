import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideRefreshCw } from '@ng-icons/lucide';
import { LayoutService } from '../../../core/services/layout.service';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { FlActionsMenu, MenuAction } from '../../../ui/overlays/actions-menu';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlStatus } from '../../../ui/primitives/status';
import { FlTag } from '../../../ui/primitives/tag';
import type { Instance } from '../data/copies.service';
import { releaseHeld } from '../data/instance-release';
import { saysSomething } from '../data/instance-data-view';
import { InstancePullRequest } from '../data/instance-pull-request.store';
import { InstancePageStore } from '../data/instance-page.store';
import { networkLabel, openToAnybody } from '../data/instance-network';
import {
  REOPENING_KEEPS_IT,
  goesAt,
  goesSooner,
  moment,
  sleepText,
  stateView,
  timeLeft,
  versionText,
} from '../data/instance-view';
import { realDataMark } from '../data/real-data';
import { pullRequestUrl, shortCommit } from '../data/previews-view';
import { instancesLink, stackQuery } from '../data/stack-links';
import { applicationLink, statusView } from '../data/stack-view';
import { InstanceData } from '../ui/instance-data';
import { CopyRealData } from '../ui/copy-real-data';
import { NotReadAgain } from '../ui/not-read-again';
import { OriginalStopped } from '../ui/original-stopped';
import { InstanceState } from '../ui/instance-state';
import { InstanceDialogs } from '../ui/instance-dialogs';
import { ListedNetwork } from '../ui/listed-network';

@Component({
  selector: 'app-instance-page',
  imports: [
    RouterLink,
    CopyRealData,
    NotReadAgain,
    OriginalStopped,
    FlActionsMenu,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlIcon,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    FlStatus,
    FlTag,
    InstanceData,
    InstanceState,
    ListedNetwork,
    FlDetails,
  ],
  providers: [
    InstancePageStore,
    InstancePullRequest,
    InstanceDialogs,
    provideIcons({ lucideRefreshCw }),
  ],
  template: `
    <div class="fl-page">
      @switch (store.state()) {
        @case ('loading') {
          <fl-panel><fl-loading-state [rows]="6" /></fl-panel>
        }
        @case ('missing') {
          <fl-panel>
            <fl-empty-state
              title="Temporary instance not found"
              body="It may have been removed, or you may not see it."
            >
              <a flButton routerLink="/apps/applications">Back to applications</a>
            </fl-empty-state>
          </fl-panel>
        }
        @case ('error') {
          <fl-panel>
            <fl-error-state
              title="Could not load the instance"
              [reason]="store.errorText()"
              (retry)="store.refresh()"
            />
          </fl-panel>
        }
        @default {
          @let instance = store.instance()!;
          <fl-page-header [title]="instance.name" [breadcrumb]="breadcrumb()">
            <ng-container headerStatus>
              <fl-status [tone]="status().tone" [label]="status().label" />
              <fl-tag>Temporary</fl-tag>
              @if (mark(); as real) {
                <fl-status [tone]="real.tone" [label]="real.label" data-testid="real-mark" />
              }
            </ng-container>
            <ng-container headerMeta>
              <span data-testid="instance-end">{{ end() }}</span>
              @if (falls(); as text) {
                <span data-testid="instance-falls-asleep">{{ text }}</span>
              }
              @if (store.clusterName(); as cluster) {
                <span>{{ cluster }}</span>
              }
              @if (wayToStack(); as stack) {
                <a
                  class="fl-link"
                  [routerLink]="stack.link"
                  [queryParams]="stack.query"
                  data-testid="instance-stack"
                  >Stack {{ stack.label }}</a
                >
              }
              @if (pullRequest(); as made) {
                @if (made.url) {
                  <a
                    class="fl-link"
                    [href]="made.url"
                    target="_blank"
                    rel="noopener"
                    data-testid="instance-pull-request"
                    >{{ made.label }}</a
                  >
                } @else {
                  <span data-testid="instance-pull-request">{{ made.label }}</span>
                }
              }
            </ng-container>
            <ng-container headerActions>
              <button
                flButton
                type="button"
                [iconOnly]="true"
                aria-label="Refresh"
                [disabled]="store.refreshing()"
                (click)="store.refresh()"
              >
                <fl-icon name="lucideRefreshCw" />
              </button>
              @if (instance.state === 'ready' && instance.addresses?.length === 1) {
                <a
                  flButton="primary"
                  [href]="instance.addresses![0].url"
                  target="_blank"
                  rel="noopener"
                  >Open</a
                >
              }
              @if (actions().length) {
                <fl-actions-menu [items]="actions()" (action)="act($event)" />
              }
            </ng-container>
          </fl-page-header>

          @if (store.errorText(); as reason) {
            <app-not-read-again [reason]="reason" (retry)="store.refresh()" />
          }
          <app-original-stopped [stopped]="instance.realData?.originalStopped" />
          <app-copy-real-data [copy]="instance" />
          <app-instance-state (again)="act('remove')" />

          @if (instance.addresses?.length || open()) {
            <fl-panel title="Addresses" [flush]="true">
              @if (store.mayAskKeys()) {
                <button
                  panelActions
                  flButton
                  size="sm"
                  type="button"
                  (click)="dialogs.addressKeys(store)"
                  data-testid="address-keys"
                >
                  For a script or a test
                </button>
              }
              @if (instance.addresses?.length) {
                <ul
                  class="divide-y divide-fl-border-subtle text-fl-body"
                  [class.border-b]="open()"
                  [class.border-fl-border-subtle]="open()"
                >
                  @for (address of instance.addresses; track address.url) {
                    <li class="flex flex-wrap gap-x-4 px-4 py-2.5">
                      <span class="w-40 font-medium">{{ address.component }}</span>
                      <a
                        class="fl-link min-w-0 break-all"
                        [href]="address.url"
                        target="_blank"
                        rel="noopener"
                        >{{ address.url }}</a
                      >
                    </li>
                  }
                </ul>
              }
              @if (open(); as said) {
                <p class="px-4 py-2.5">
                  <fl-status
                    class="fl-status--wrap"
                    tone="warning"
                    [label]="said"
                    data-testid="open-to-anybody"
                  />
                </p>
              }
            </fl-panel>
          }
          @if (instance.state !== 'removed' && instance.network; as network) {
            <fl-panel title="Network">
              <p class="text-fl-body">It can reach: {{ reach(network) }}</p>
              <app-listed-network class="mt-2 block" [network]="network" />
              <fl-details
                label="What this means"
                about="for the network"
                [items]="[network.means]"
                data-testid="network-means"
              />
            </fl-panel>
          }

          @if (components().length) {
            <fl-panel title="Components" [count]="components().length" [flush]="true">
              <ul class="divide-y divide-fl-border-subtle text-fl-body">
                @for (component of components(); track component.id) {
                  <li
                    class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5"
                    data-testid="instance-component"
                  >
                    <a
                      class="fl-link font-medium"
                      [routerLink]="component.open.commands"
                      [queryParams]="component.open.query"
                      >{{ component.name }}</a
                    >
                    <span class="text-fl-body-sm break-all text-fl-ink-muted">{{
                      component.version
                    }}</span>
                    <fl-status
                      class="ml-auto"
                      [tone]="component.status.tone"
                      [label]="component.status.label"
                    />
                  </li>
                }
              </ul>
            </fl-panel>
          }

          @if (hasData()) {
            <app-instance-data [data]="instance.data" />
          }
        }
      }
    </div>
  `,
})
export class InstancePage {
  private readonly layout = inject(LayoutService);
  protected readonly store = inject(InstancePageStore);
  protected readonly dialogs = inject(InstanceDialogs);
  private readonly masked = inject(MaskModeService).enabled;

  protected readonly reach = networkLabel;
  private readonly again = inject(InstancePullRequest);
  protected readonly status = computed(() =>
    this.again.building()
      ? { tone: 'progress' as const, label: 'Last commit being built' }
      : stateView(this.store.instance()!),
  );
  protected readonly open = computed(() => {
    const instance = this.store.instance()!;
    return instance.state === 'removed' ? null : openToAnybody(instance);
  });
  protected readonly mark = computed(() => realDataMark(this.store.instance()!));
  protected readonly end = computed(() => {
    const instance = this.store.instance()!;
    const { state, removedAt, removalAskedAt } = instance;
    if (state === 'removed' && removedAt) return `Removed on ${moment(removedAt)}`;
    if (removalAskedAt) return `Removal asked on ${moment(removalAskedAt)}`;
    const goes = goesAt(instance);
    const end = `Goes away ${timeLeft(goes)}, on ${moment(goes)}`;
    return goesSooner(instance)
      ? `${end}, because its pull request is closed. ${REOPENING_KEEPS_IT}`
      : end;
  });
  protected readonly falls = computed(() => {
    const instance = this.store.instance()!;
    return instance.state === 'ready' ? sleepText(instance) : '';
  });
  protected readonly pullRequest = computed(() => {
    const { pullRequest } = this.store.instance()!.origin;
    return pullRequest
      ? {
          label: `Pull request ${pullRequest.repository} #${pullRequest.number}${pullRequest.fork ? ', from a fork' : ''}`,
          url: this.masked() ? null : pullRequestUrl(pullRequest),
        }
      : null;
  });
  protected readonly hasData = computed(() => saysSomething(this.store.instance()!.data));
  protected readonly components = computed(() => {
    const { id, components, versions } = this.store.instance()!;
    return components.map((c) => {
      const other = versions.find((v) => v.component === c.name);
      return {
        id: c.applicationId,
        name: c.name,
        open: applicationLink(c.applicationId, c.name, `/apps/stack-instances/${id}`),
        version: other ? versionOf(other) : 'As in the stack',
        status: statusView(c.status),
      };
    });
  });
  /** Data in doubt has its ways out on the page itself, with what each of them loses. */
  private readonly dataActions = computed<readonly MenuAction[]>(() =>
    this.store.instance()!.state === 'needs_check'
      ? []
      : [
          ...(this.store.savedAt()
            ? [
                this.withRole(
                  { id: 'restore-data', label: 'Restore saved data' },
                  this.store.mayRestore(),
                ),
              ]
            : []),
          ...(this.store.mayRenewData()
            ? [this.awake({ id: 'empty-data', label: 'Start again with empty data' })]
            : []),
          ...(this.store.takesRealData()
            ? [
                this.withRole(
                  { id: 'real-data', label: 'Replace its data with that of the original' },
                  this.store.mayCopyData(),
                ),
              ]
            : []),
        ],
  );
  private readonly release = computed<readonly MenuAction[]>(() => {
    if (!this.store.mayRelease()) return [];
    const held = releaseHeld(this.store.instance()!);
    const action = { id: 'release', label: 'Release this version' };
    return [held ? { ...action, disabled: true, hint: held } : action];
  });
  protected readonly actions = computed<readonly MenuAction[]>(() => [
    ...this.release(),
    ...(this.store.mayExtend() ? [{ id: 'extend', label: 'Extend' }] : []),
    ...(this.store.mayChange() ? [this.awake({ id: 'versions', label: 'Change versions' })] : []),
    ...this.dataActions(),
    ...(this.store.maySleep() ? [{ id: 'sleep', label: 'Put to sleep' }] : []),
    ...(this.store.mayRemove()
      ? [{ id: 'remove', label: 'Remove', danger: true, separatorBefore: true }]
      : []),
  ]);
  private readonly stack = computed(() => {
    const { name, stackId, projectId } = this.store.instance()!;
    const label = name.replace(/ \([0-9a-z]{6}\)$/, '');
    return stackId
      ? { label, link: instancesLink(stackId), query: stackQuery(projectId) }
      : undefined;
  });
  /** On a phone there is no breadcrumb to lead there. */
  protected readonly wayToStack = computed(() => (this.layout.phone() ? this.stack() : undefined));
  protected readonly breadcrumb = computed(() => {
    const stack = this.stack();
    return [
      { label: 'Applications', link: '/apps/applications' },
      ...(stack ? [stack] : []),
      { label: this.store.instance()!.name },
    ];
  });

  constructor() {
    const { paramMap, queryParamMap } = inject(ActivatedRoute).snapshot;
    this.store.open(paramMap.get('id') ?? '', queryParamMap.get('project'));
  }

  private withRole(action: MenuAction, allowed: boolean): MenuAction {
    return allowed
      ? this.awake(action)
      : { ...action, disabled: true, hint: 'You need a role that allows copying data' };
  }

  private awake(action: MenuAction): MenuAction {
    const hint = this.store.heldBySleep();
    return hint ? { ...action, disabled: true, hint } : action;
  }

  protected act(action: string): void {
    if (action === 'release') this.dialogs.release(this.store);
    else if (action === 'sleep') void this.store.sleep();
    else if (action === 'extend') this.dialogs.extend(this.store);
    else if (action === 'versions') this.dialogs.changeVersions(this.store);
    else if (action === 'restore-data') void this.store.restoreData();
    else if (action === 'empty-data') void this.store.recreateData();
    else if (action === 'real-data') this.dialogs.realData(this.store);
    else if (action === 'remove') this.dialogs.remove(this.store);
  }
}

const versionOf = ({ from, ref, commit }: Instance['versions'][number]): string =>
  versionText(from, ref) + (commit && from !== 'commit' ? ` (${shortCommit(commit)})` : '');
