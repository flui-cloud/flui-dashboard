import { Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideRefreshCw } from '@ng-icons/lucide';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ToastService } from '../../../shared/services/toast.service';
import { FlActionsMenu, MenuAction } from '../../../ui/overlays/actions-menu';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTabs } from '../../../ui/patterns/tabs';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlStatus } from '../../../ui/primitives/status';
import { FlTag } from '../../../ui/primitives/tag';
import { markOf } from '../data/real-data';
import { StackAccess } from '../data/stack-access';
import { StackPageStore } from '../data/stack-page.store';
import {
  cloneStackLink,
  editStackLink,
  instancesLink,
  previewsLink,
  stackLink,
  stackQuery,
} from '../data/stack-links';
import { ExportStackService } from '../ui/export-stack-dialog';
import { StackCloning } from '../ui/stack-cloning';
import { NotReadAgain } from '../ui/not-read-again';
import { RenameStackService } from '../ui/rename-stack-dialog';

const EXPORT: MenuAction = { id: 'export', label: 'Export to a file' };
const RENAME: MenuAction = { id: 'rename', label: 'Rename' };
const COPY: MenuAction = { id: 'copy', label: 'Make a permanent copy' };
const DISSOLVE: MenuAction = {
  id: 'dissolve',
  label: 'Dissolve stack',
  hint: 'The applications stay',
};

@Component({
  selector: 'app-stack-page',
  imports: [
    RouterLink,
    RouterOutlet,
    FlActionsMenu,
    FlAlert,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlIcon,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    FlStatus,
    FlTabs,
    FlTag,
    StackCloning,
    NotReadAgain,
  ],
  providers: [StackPageStore, provideIcons({ lucideRefreshCw })],
  template: `
    <div class="fl-page">
      @switch (store.state()) {
        @case ('loading') {
          <fl-panel><fl-loading-state [rows]="6" /></fl-panel>
        }
        @case ('missing') {
          <fl-panel>
            <fl-empty-state
              title="Stack not found"
              body="It may have been dissolved, or you may not see it. Its applications are in the list."
            >
              <a flButton routerLink="/apps/applications">Back to applications</a>
            </fl-empty-state>
          </fl-panel>
        }
        @case ('error') {
          <fl-panel>
            <fl-error-state
              title="Could not load the stack"
              [reason]="store.errorText()"
              (retry)="store.refresh()"
            />
          </fl-panel>
        }
        @default {
          @let stack = store.stack()!;
          <fl-page-header [title]="stack.name" [breadcrumb]="breadcrumb()">
            <ng-container headerStatus>
              @if (store.status(); as status) {
                <fl-status [tone]="status.tone" [label]="status.label" />
              }
              <fl-tag>Stack</fl-tag>
              @if (stack.copiedData; as copied) {
                @let mark = markOf(copied);
                <fl-status [tone]="mark.tone" [label]="mark.label" data-testid="real-mark" />
              }
            </ng-container>
            <ng-container headerMeta>
              @if (store.projectName(); as project) {
                <span>{{ project }}</span>
              }
              @if (store.clusterName(); as cluster) {
                <span>{{ cluster }}</span>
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
              @if (store.mayChange()) {
                <a
                  flButton
                  [routerLink]="editLink()"
                  [queryParams]="editQuery()"
                  data-testid="edit-stack"
                  >Edit components</a
                >
              }
              @if (actions().length) {
                <fl-actions-menu [items]="actions()" (action)="act($event)" />
              }
            </ng-container>
            @if (hasInstances()) {
              <fl-tabs [tabs]="tabs()" label="Stack sections" />
            }
          </fl-page-header>

          @if (store.errorText(); as reason) {
            <app-not-read-again [reason]="reason" (retry)="store.refresh()" />
          }
          @for (stop of store.stopped(); track $index) {
            <fl-alert tone="error" title="A copy stopped this stack" data-testid="stopped-for-copy">
              {{ stop.message }}
              @if (stop.copy; as copy) {
                <a
                  alertActions
                  flButton
                  size="sm"
                  [routerLink]="copy"
                  [queryParams]="editQuery()"
                  data-testid="stopped-for"
                  >See the copy</a
                >
              }
            </fl-alert>
          }
          @if (stack.cloning) {
            <app-stack-cloning (done)="store.refresh()" (gone)="leave(stack.name)" />
          }
          <router-outlet class="hidden" />
        }
      }
    </div>
  `,
})
export class StackPage {
  protected readonly store = inject(StackPageStore);
  protected readonly markOf = markOf;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly sandbox = inject(SandboxService);
  private readonly access = inject(StackAccess);
  private readonly renameDialog = inject(RenameStackService);
  private readonly exportDialog = inject(ExportStackService);

  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });

  /** Its file is only whole for who sees all of it. While it is being made, all there is to do is on the page. */
  protected readonly actions = computed<readonly MenuAction[]>(() => {
    const stack = this.store.stack();
    if (!stack || stack.cloning) return [];
    const file = stack.partial ? [] : [EXPORT];
    const copy = this.access.mayCopyThis(stack) ? [COPY] : [];
    return this.store.mayChange() ? [RENAME, ...copy, ...file, DISSOLVE] : [...copy, ...file];
  });
  protected readonly breadcrumb = computed(() => [
    { label: 'Applications', link: '/apps/applications' },
    { label: this.store.stack()?.name ?? '' },
  ]);
  protected readonly editLink = computed(() => editStackLink(this.params().get('id') ?? ''));
  protected readonly editQuery = computed(() => stackQuery(this.store.stack()?.projectId));

  /** Only a saved stack has instances, and not in a trial area. */
  protected readonly hasInstances = computed(
    () => !!this.store.stack()?.saved && !this.store.stack()?.cloning && !this.sandbox.inSandbox(),
  );
  protected readonly tabs = computed(() => {
    const { id = '', projectId } = this.store.stack() ?? {};
    const query = stackQuery(projectId);
    return [
      { label: 'Overview', link: stackLink(id), query, exact: true },
      { label: 'Instances', link: instancesLink(id), query },
      { label: 'Previews', link: previewsLink(id), query },
    ];
  });

  constructor() {
    effect(() => {
      const id = this.params().get('id');
      const project = this.route.snapshot.queryParamMap.get('project');
      if (id) untracked(() => this.store.open(id, project));
    });
  }

  protected act(action: string): void {
    const stack = this.store.stack();
    if (!stack) return;
    if (action === 'rename') {
      this.renameDialog.open({ name: stack.name, save: (name) => this.store.rename(name) });
    } else if (action === 'copy') {
      void this.router.navigate(cloneStackLink(stack.id), {
        queryParams: stackQuery(stack.projectId),
      });
    } else if (action === 'export') {
      this.exportDialog.open(stack);
    } else if (action === 'dissolve') {
      void this.dissolve();
    }
  }

  protected leave(name: string): void {
    this.toast.showSuccess(`Everything made for ${name} is gone`);
    this.store.reloadList();
    void this.router.navigate(['/apps/applications'], { replaceUrl: true });
  }

  private async dissolve(): Promise<void> {
    if (await this.store.dissolve())
      void this.router.navigate(['/apps/applications'], { replaceUrl: true });
  }
}
