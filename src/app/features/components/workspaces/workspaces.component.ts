import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { WorkspaceOptionsDto } from '../../../core/api/model/workspaceOptionsDto';
import { PermissionService } from '../../../core/services/permission.service';
import { whenBack } from '../../../core/state/when-back';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { isMoving } from '../../model/workspaces.models';
import { saidBy } from '../operators/operators.component';
import { WorkspaceActions } from './workspace-actions';
import { WorkspaceCardComponent } from './workspace-card.component';
import { WORKSPACE_ICONS } from './workspace-icons';

const LOOK_AGAIN_MS = 2_000;
const QUIET_MS = 30_000;

/** Looking at this page never turns a Workspace on. */
@Component({
  selector: 'app-workspaces',
  imports: [
    RouterLink,
    FlAlert,
    FlPageHeader,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlButton,
    FlIcon,
    WorkspaceCardComponent,
  ],
  providers: [WORKSPACE_ICONS],
  template: `
    <div class="fl-page">
      <fl-page-header title="Workspaces">
        @if (manages()) {
          <a
            headerActions
            flButton="ghost"
            [iconOnly]="true"
            routerLink="/workspaces/everyone"
            aria-label="Everyone's Workspaces"
            title="Everyone's Workspaces"
            data-testid="everyone"
          >
            <fl-icon name="lucideUsers" [size]="18" />
          </a>
        }
        @if (mayAdd()) {
          <a headerActions flButton="primary" routerLink="/workspaces/new" data-testid="new">
            <fl-icon name="lucidePlus" />New
          </a>
        }
      </fl-page-header>

      @if (problem(); as said) {
        <fl-alert tone="error" title="That did not work">{{ said }}</fl-alert>
      }

      @if (workspaces(); as list) {
        @if (list.length) {
          <div class="fl-cards">
            @for (workspace of list; track workspace.id) {
              <app-workspace-card
                [workspace]="workspace"
                [busy]="busy() === workspace.id"
                (off)="turnOff(workspace)"
              />
            }
          </div>
        } @else if (ready()) {
          <fl-empty-state
            icon="lucideSquareTerminal"
            title="A computer of your own"
            body="A terminal with your files and your coding agents, from any device."
          >
            <a
              flButton="primary"
              class="fl-btn--touch"
              routerLink="/workspaces/new"
              data-testid="new"
            >
              <fl-icon name="lucidePlus" />New Workspace
            </a>
          </fl-empty-state>
        } @else {
          <fl-empty-state
            icon="lucideLock"
            title="Not available here"
            [body]="unavailable()"
            data-testid="unavailable"
          />
        }
      } @else if (unread()) {
        <fl-error-state title="Flui did not answer" (retry)="load()" />
      } @else {
        <fl-loading-state [rows]="4" />
      }
    </div>
  `,
})
export class WorkspacesComponent {
  private readonly api = inject(WorkspacesService);
  private readonly actions = inject(WorkspaceActions);
  private readonly permissions = inject(PermissionService);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private gone = false;

  protected readonly workspaces = signal<WorkspaceDto[] | null>(null);
  protected readonly options = signal<WorkspaceOptionsDto | null>(null);
  protected readonly unread = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly problem = signal<string | null>(null);

  protected readonly manages = computed(() => this.permissions.can('cluster:manage'));
  protected readonly ready = computed(() => {
    const options = this.options();
    return !!options?.allowed && options.clusters.some((c) => c.ready);
  });
  protected readonly mayAdd = computed(() => {
    const mine = this.workspaces()?.length ?? 0;
    return this.ready() && mine > 0 && mine < (this.options()?.max ?? 0);
  });
  protected readonly unavailable = computed(() => {
    const options = this.options();
    if (options && !options.max) return 'Workspaces are turned off on this installation.';
    if (options && !options.allowed) return 'Ask an administrator for permission to create apps.';
    return 'The servers cannot keep Workspaces apart from each other yet.';
  });

  constructor() {
    whenBack(() => this.load());
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.timer);
    });
    void this.load();
  }

  protected async load(): Promise<void> {
    try {
      const [workspaces, options] = await firstValueFrom(
        forkJoin([this.api.workspacesControllerList(), this.api.workspacesControllerOptions()]),
      );
      this.options.set(options);
      this.workspaces.set(workspaces);
      this.unread.set(false);
    } catch {
      this.unread.set(true);
    }
    clearTimeout(this.timer);
    if (this.gone || document.hidden) return;
    const moving = this.workspaces()?.some(isMoving);
    this.timer = setTimeout(() => void this.load(), moving ? LOOK_AGAIN_MS : QUIET_MS);
  }

  protected async turnOff(workspace: WorkspaceDto): Promise<void> {
    this.busy.set(workspace.id);
    this.problem.set(null);
    try {
      await this.actions.turnOff(workspace);
      await this.load();
    } catch (error) {
      this.problem.set(saidBy(error));
    } finally {
      this.busy.set(null);
    }
  }
}
