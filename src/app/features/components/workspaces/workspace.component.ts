import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { WorkspaceChatDto } from '../../../core/api/model/workspaceChatDto';
import { whenBack } from '../../../core/state/when-back';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlIcon } from '../../../ui/primitives/icon';
import { isMoving } from '../../model/workspaces.models';
import { saidBy } from '../operators/operators.component';
import { AgentChatList } from './chat/agent-chat-list';
import { WorkspaceActions } from './workspace-actions';
import { WorkspaceAgentsComponent } from './workspace-agents.component';
import { WorkspaceBackupsComponent } from './workspace-backups.component';
import { WorkspaceCardComponent } from './workspace-card.component';
import { WORKSPACE_ICONS } from './workspace-icons';
import { WorkspaceJobsComponent } from './workspace-jobs.component';

const LOOK_AGAIN_MS = 2_000;
const QUIET_MS = 20_000;
const FEW = 5;

@Component({
  selector: 'app-workspace',
  imports: [
    RouterLink,
    FlAlert,
    FlPageHeader,
    FlErrorState,
    FlLoadingState,
    FlIcon,
    AgentChatList,
    WorkspaceAgentsComponent,
    WorkspaceBackupsComponent,
    WorkspaceCardComponent,
    WorkspaceJobsComponent,
  ],
  providers: [WORKSPACE_ICONS],
  template: `
    <div class="fl-page max-w-[760px]">
      @if (workspace(); as workspace) {
        <fl-page-header
          [title]="workspace.name"
          [breadcrumb]="[{ label: 'Workspaces', link: '/workspaces' }, { label: workspace.name }]"
        />
        @if (problem(); as said) {
          <fl-alert tone="error" title="That did not work">{{ said }}</fl-alert>
        }
        <app-workspace-card
          [workspace]="workspace"
          [own]="true"
          [busy]="busy()"
          (off)="turnOff(workspace)"
        />
        @if (others().length) {
          <section class="flex flex-col gap-2">
            <h2 class="m-0 text-fl-section-title">Open now</h2>
            <div class="flex flex-wrap gap-2">
              @for (terminal of others(); track terminal.name) {
                <a
                  class="fl-can fl-can--link"
                  [routerLink]="['/workspaces', workspace.id, 'terminal']"
                  [queryParams]="{ t: terminal.name }"
                  data-testid="terminal"
                  ><fl-icon name="lucideSquareTerminal" [size]="14" />{{ terminal.name }}</a
                >
              }
            </div>
          </section>
        }
        @if (chats().length) {
          <section class="flex flex-col gap-2" data-testid="chats">
            <h2 class="m-0 text-fl-section-title">Conversations</h2>
            <app-agent-chat-list
              class="fl-panel"
              [workspaceId]="workspace.id"
              [chats]="allChats() ? chats() : chats().slice(0, few)"
            />
            @if (chats().length > few && !allChats()) {
              <button
                type="button"
                class="fl-can fl-can--link self-start"
                (click)="allChats.set(true)"
                data-testid="all-chats"
              >
                All {{ chats().length }}
              </button>
            }
          </section>
        }
        @if (workspace.status === 'running') {
          <app-workspace-agents [workspaceId]="workspace.id" />
        }
        <app-workspace-jobs [workspace]="workspace" (changed)="load()" />
        <app-workspace-backups [workspace]="workspace" (changed)="load()" />
      } @else if (unread()) {
        <fl-error-state title="Flui did not answer" (retry)="load()" />
      } @else {
        <fl-loading-state [rows]="5" />
      }
    </div>
  `,
})
export class WorkspaceComponent {
  private readonly api = inject(WorkspacesService);
  private readonly actions = inject(WorkspaceActions);
  private readonly router = inject(Router);
  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { requireSync: true },
  );
  private timer: ReturnType<typeof setTimeout> | undefined;
  private gone = false;

  protected readonly workspace = signal<WorkspaceDto | null>(null);
  protected readonly unread = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly chats = signal<WorkspaceChatDto[]>([]);
  protected readonly allChats = signal(false);
  protected readonly few = FEW;
  protected readonly others = computed(() => this.workspace()?.terminals ?? []);

  constructor() {
    whenBack(() => this.load());
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.timer);
    });
    void this.load();
  }

  protected async load(): Promise<void> {
    clearTimeout(this.timer);
    try {
      this.workspace.set(await firstValueFrom(this.api.workspacesControllerOne(this.id())));
      this.unread.set(false);
    } catch (error) {
      if (error instanceof HttpErrorResponse && [400, 404].includes(error.status)) {
        if (!this.gone) await this.router.navigateByUrl('/workspaces', { replaceUrl: true });
        return;
      }
      this.unread.set(true);
    }
    await this.lookAtChats();
    if (this.gone || document.hidden) return;
    const now = this.workspace();
    this.timer = setTimeout(
      () => void this.load(),
      now && isMoving(now) ? LOOK_AGAIN_MS : QUIET_MS,
    );
  }

  /** They are in the Workspace itself, which says nothing about them while it is off. */
  private async lookAtChats(): Promise<void> {
    if (this.workspace()?.status !== 'running') {
      this.chats.set([]);
      return;
    }
    try {
      this.chats.set(await firstValueFrom(this.api.workspacesControllerListChats(this.id())));
    } catch {
      // The rest of the page does not depend on them.
    }
  }

  protected async turnOff(workspace: WorkspaceDto): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      await this.actions.turnOff(workspace);
      await this.load();
    } catch (error) {
      this.problem.set(saidBy(error));
    } finally {
      this.busy.set(false);
    }
  }
}
