import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { WorkspacesService } from '../../core/api/api/workspaces.service';
import { WorkspaceChatDto } from '../../core/api/model/workspaceChatDto';
import { WorkspaceDto } from '../../core/api/model/workspaceDto';
import { WorkspaceOptionsDto } from '../../core/api/model/workspaceOptionsDto';
import { SandboxService } from '../../core/services/sandbox.service';
import { whenBack } from '../../core/state/when-back';
import { IntroHelp } from '../../features/introductions/intro-help';
import { IntroStage } from '../../features/introductions/intro-stage';
import { isMoving } from '../../features/model/workspaces.models';
import { FlIcon } from '../../ui/primitives/icon';
import { Task, tasksOf } from '../model/tasks';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';

const LOOK_AGAIN_MS = 2_000;
const QUIET_MS = 15_000;

/** What the person's coding agents are on. Looking here never turns a Workspace on. */
@Component({
  selector: 'app-agents-screen',
  imports: [RouterLink, FlIcon, IntroHelp, IntroStage, PhoneBar],
  providers: [PHONE_ICONS],
  host: { class: 'fa-screen' },
  template: `
    <ng-template #first>
      <a class="fa-btn fa-btn--grow" routerLink="/workspaces/new" data-testid="new"
        ><fl-icon name="lucidePlus" [size]="20" />New Workspace</a
      >
    </ng-template>
    <app-bar title="Workspaces">
      @if (workspaces()?.length) {
        <app-intro-help section="workspaces" />
      }
    </app-bar>
    <div class="fa-body" style="padding: 12px 20px 16px">
      @if (workspaces()) {
        @if (tasks().length) {
          <ul class="fa-list fa-list--open">
            @for (task of tasks(); track task.key) {
              <li>
                <a
                  class="fa-line fa-line--task"
                  [routerLink]="[
                    '/workspaces',
                    task.workspace,
                    ...(task.chat ? ['chats', task.chat] : ['terminal']),
                  ]"
                  [queryParams]="task.chat ? {} : { t: task.terminal }"
                  data-testid="task"
                >
                  <span
                    class="fa-disc fa-disc--square"
                    [class.fa-disc--accent]="task.yours"
                    aria-hidden="true"
                    ><fl-icon [name]="iconOf(task)" [size]="24" [class.fa-turning]="task.moving"
                  /></span>
                  <span class="fa-line__text">
                    <span class="fa-line__name fa-line__name--strong">{{ task.title }}</span>
                    <span class="fa-line__note">{{ task.note }}</span>
                  </span>
                  <span
                    class="fa-line__value"
                    [class]="task.yours ? 'fa-accent fa-line__value--strong' : ''"
                    data-testid="state"
                    >{{ task.state }}</span
                  >
                </a>
              </li>
            }
          </ul>
        } @else if (workspaces()?.length) {
          <div class="fa-empty">
            <span class="fa-disc fa-disc--large fa-disc--soft"
              ><fl-icon name="lucideSquareTerminal" [size]="32"
            /></span>
            <h2 class="fa-empty__title">Your coding agents, in your pocket</h2>
          </div>
        } @else {
          <app-intro-stage
            section="workspaces"
            [titled]="false"
            [action]="first"
            [blocked]="ready() ? null : unavailable()"
          />
        }
      } @else if (unread()) {
        <div class="fa-empty">
          <span class="fa-disc fa-disc--large fa-disc--warn"
            ><fl-icon name="lucideCloudOff" [size]="32"
          /></span>
          <h2 class="fa-empty__title">Flui did not answer</h2>
          <button type="button" class="fa-btn" (click)="load()">Try again</button>
        </div>
      } @else {
        @for (n of [1, 2, 3]; track n) {
          <span class="fa-wait" style="height: 52px; margin: 16px 0"></span>
        }
      }

      @if (workspaces() || unread()) {
        <ul class="fa-list" style="margin-top: 16px">
          @for (workspace of workspaces() ?? []; track workspace.id) {
            <li>
              <a
                class="fa-line"
                [routerLink]="['/workspaces', workspace.id]"
                data-testid="workspace"
              >
                <span class="fa-line__text"
                  ><span class="fa-line__name">{{ workspace.name }}</span></span
                >
                <span class="fa-line__value">Workspace</span>
                <fl-icon name="lucideChevronRight" [size]="18" />
              </a>
            </li>
          }
          @if (sandbox.allows('GET', '/operators')) {
            <li>
              <a class="fa-line" routerLink="/operators">
                <span class="fa-line__text">Operators</span>
                <span class="fa-line__value">On watch for you</span>
                <fl-icon name="lucideChevronRight" [size]="18" />
              </a>
            </li>
          }
          <li>
            <a class="fa-line" routerLink="/agents">
              <span class="fa-line__text">Connected agents</span>
              <fl-icon name="lucideChevronRight" [size]="18" />
            </a>
          </li>
        </ul>
      }
    </div>
    @if (ready() && workspaces()?.length) {
      <div class="fa-foot">
        <a class="fa-btn fa-btn--grow" routerLink="/workspaces/task" data-testid="new"
          ><fl-icon name="lucidePlus" [size]="20" />New task</a
        >
      </div>
    }
  `,
})
export class AgentsScreen {
  private readonly api = inject(WorkspacesService);
  protected readonly sandbox = inject(SandboxService);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private gone = false;

  protected readonly workspaces = signal<WorkspaceDto[] | null>(null);
  private readonly chats = signal<ReadonlyMap<string, WorkspaceChatDto[]>>(new Map());
  protected readonly options = signal<WorkspaceOptionsDto | null>(null);
  protected readonly unread = signal(false);

  protected readonly tasks = computed(() => tasksOf(this.workspaces() ?? [], this.chats()));
  protected readonly ready = computed(() => {
    const options = this.options();
    return !!options?.allowed && options.clusters.some((c) => c.ready);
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
      await this.lookInside(workspaces);
    } catch {
      this.unread.set(true);
    }
    clearTimeout(this.timer);
    if (this.gone || document.hidden) return;
    const moving = this.workspaces()?.some(isMoving);
    this.timer = setTimeout(() => void this.load(), moving ? LOOK_AGAIN_MS : QUIET_MS);
  }

  protected iconOf(task: Task): string {
    if (task.moving) return 'lucideLoaderCircle';
    return task.chat ? 'lucideMessageCircle' : 'lucideSquareTerminal';
  }

  /** The list says what was seen up to a minute ago; asking for one looks again. */
  private async lookInside(workspaces: readonly WorkspaceDto[]): Promise<void> {
    const on = workspaces.filter((w) => w.status === 'running');
    const [seen, talks] = await Promise.all([
      Promise.allSettled(on.map((w) => firstValueFrom(this.api.workspacesControllerOne(w.id)))),
      Promise.allSettled(
        on.map((w) => firstValueFrom(this.api.workspacesControllerListChats(w.id))),
      ),
    ]);
    const before = this.chats();
    this.chats.set(
      new Map(
        on.map(({ id }, at) => {
          const said = talks[at];
          return [id, said.status === 'fulfilled' ? said.value : (before.get(id) ?? [])];
        }),
      ),
    );
    const now = new Map(
      seen.flatMap((r) => (r.status === 'fulfilled' ? [[r.value.id, r.value]] : [])),
    );
    this.workspaces.update((all) => all?.map((w) => now.get(w.id) ?? w) ?? null);
  }
}
