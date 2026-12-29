import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { WorkspacesService } from '../../core/api/api/workspaces.service';
import { WorkspaceAgentDto } from '../../core/api/model/workspaceAgentDto';
import { WorkspaceDto } from '../../core/api/model/workspaceDto';
import { WorkspaceFolderDto } from '../../core/api/model/workspaceFolderDto';
import { poll } from '../../core/state/poll';
import { WorkspaceActions } from '../../features/components/workspaces/workspace-actions';
import { isMoving, lastPart, terminalFor } from '../../features/model/workspaces.models';
import { WorkspaceHandoffService } from '../../features/service/workspace-handoff.service';
import { FlIcon } from '../../ui/primitives/icon';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';

const LOOK_AGAIN_MS = 2_000;

/** Which agent, on what. Start sends it the words; in the terminal the person sends them. */
@Component({
  selector: 'app-task-screen',
  imports: [FlIcon, PhoneBar],
  providers: [PHONE_ICONS],
  host: { class: 'fa-screen' },
  template: `
    <app-bar title="New task" back="/workspaces" />
    <div class="fa-body" style="padding: 8px 0 16px">
      @if (unread()) {
        <div class="fa-empty">
          <h2 class="fa-empty__title">Could not look inside</h2>
          <button type="button" class="fa-btn" (click)="load()">Try again</button>
        </div>
      } @else {
        @if (workspaces().length > 1) {
          <div class="fa-chips" role="group" aria-label="Workspace">
            @for (one of workspaces(); track one.id) {
              <button
                type="button"
                class="fa-chip"
                [attr.aria-pressed]="one.id === workspace()?.id"
                (click)="pick(one.id)"
              >
                {{ one.name }}
              </button>
            }
          </div>
        }
        @if (workspace()?.status !== 'running' && workspace(); as off) {
          <div class="fa-empty">
            <span class="fa-disc fa-disc--large"
              ><fl-icon
                [name]="moving() ? 'lucideLoaderCircle' : 'lucideMoon'"
                [size]="32"
                [class.fa-turning]="moving()"
            /></span>
            <h2 class="fa-empty__title">
              {{ sayOff(off) }}
            </h2>
            @if (!moving()) {
              <button
                type="button"
                class="fa-btn"
                [disabled]="busy()"
                (click)="turnOn(off)"
                data-testid="turn-on"
              >
                Turn it on
              </button>
            }
          </div>
        } @else if (agents(); as list) {
          <ul
            class="fa-list fa-list--open"
            style="padding: 0 20px"
            role="radiogroup"
            aria-label="Agent"
          >
            @for (one of list; track one.name) {
              <li>
                <button
                  type="button"
                  role="radio"
                  class="fa-line fa-line--task"
                  [attr.aria-checked]="one.name === agent()?.name"
                  (click)="chosen.set(one.name)"
                  [attr.data-testid]="'agent-' + one.name"
                >
                  <span
                    class="fa-disc fa-disc--square"
                    [class.fa-disc--accent]="one.name === agent()?.name"
                    ><fl-icon
                      [name]="one.version ? 'lucideSquareTerminal' : 'lucideDownload'"
                      [size]="24"
                  /></span>
                  <span class="fa-line__text">
                    <span class="fa-line__name--strong">{{ one.label }}</span>
                    <span class="fa-line__note">{{ one.version ?? 'Not installed' }}</span>
                  </span>
                  @if (one.name === agent()?.name) {
                    <fl-icon class="fa-good" name="lucideCheck" [size]="20" />
                  }
                </button>
              </li>
            }
          </ul>
          @if (agent()?.version) {
            @if (folders().length > 1) {
              <h2 class="fa-heading" style="margin: 16px 20px 4px">Where</h2>
              <div class="fa-chips" role="group" aria-label="Work in">
                @for (folder of folders(); track folder.path) {
                  <button
                    type="button"
                    class="fa-chip"
                    [attr.aria-pressed]="where() === folder.path"
                    (click)="where.set(folder.path)"
                    data-testid="folder"
                  >
                    {{ folder.name }}
                  </button>
                }
              </div>
            }
            @if (agent()?.planInChat === false) {
              <p class="fa-card__text" style="margin: 12px 20px 0" data-testid="plan-hint">
                With a Claude plan, use the terminal. Start needs an API key.
              </p>
            }
            <label class="fa-type" style="margin: 12px 20px 0">
              <span class="fl-sr">What should it do?</span>
              <textarea
                #words
                rows="3"
                placeholder="What should it do?"
                (input)="wish.set(words.value)"
                data-testid="wish"
              ></textarea>
            </label>
          }
        } @else {
          @for (n of [1, 2, 3]; track n) {
            <span class="fa-wait" style="height: 52px; margin: 16px 20px"></span>
          }
        }
      }
    </div>
    @if (agent(); as one) {
      <div class="fa-foot">
        <button type="button" class="fa-btn fa-btn--grow" (click)="go(one)" data-testid="go">
          {{ one.version ? 'Start' : 'Install ' + one.label }}
        </button>
        @if (one.version) {
          <button
            type="button"
            class="fa-btn fa-btn--soft"
            [attr.aria-label]="one.label + ' in the terminal'"
            (click)="inTerminal(one)"
            data-testid="in-terminal"
          >
            <fl-icon name="lucideSquareTerminal" [size]="24" />
          </button>
        }
      </div>
    }
  `,
})
export class TaskScreen implements OnInit {
  private readonly api = inject(WorkspacesService);
  private readonly actions = inject(WorkspaceActions);
  private readonly handoff = inject(WorkspaceHandoffService);
  private readonly router = inject(Router);

  protected readonly workspaces = signal<WorkspaceDto[]>([]);
  private readonly picked = signal<string | null>(null);
  protected readonly workspace = computed(
    () =>
      this.workspaces().find((w) => w.id === this.picked()) ??
      this.workspaces().find((w) => w.status === 'running') ??
      this.workspaces()[0] ??
      null,
  );
  protected readonly moving = computed(() => {
    const workspace = this.workspace();
    return !!workspace && isMoving(workspace);
  });
  protected readonly agents = signal<WorkspaceAgentDto[] | null>(null);
  private readonly found = signal<WorkspaceFolderDto[]>([]);
  protected readonly chosen = signal<string | null>(null);
  protected readonly where = signal('/work');
  protected readonly wish = signal('');
  protected readonly unread = signal(false);
  protected readonly busy = signal(false);

  protected readonly agent = computed(() => {
    const list = this.agents() ?? [];
    return (
      list.find((a) => a.name === this.chosen()) ?? list.find((a) => a.version) ?? list[0] ?? null
    );
  });
  protected readonly folders = computed(() => [
    { path: '/work', name: 'All files' },
    ...this.found().map(({ path }) => ({ path, name: lastPart(path) })),
  ]);

  protected sayOff({ name, status }: WorkspaceDto): string {
    if (status === 'starting') return `Starting ${name}`;
    return this.moving() ? `${name} is turning off` : `${name} is off`;
  }

  constructor() {
    poll(() => {
      if (this.moving()) void this.load();
    }, LOOK_AGAIN_MS);
  }

  ngOnInit(): void {
    void this.load();
  }

  protected pick(id: string): void {
    this.picked.set(id);
    this.agents.set(null);
    this.where.set('/work');
    void this.load();
  }

  protected async load(): Promise<void> {
    this.unread.set(false);
    try {
      this.workspaces.set(await firstValueFrom(this.api.workspacesControllerList()));
      const workspace = this.workspace();
      if (!workspace) {
        await this.router.navigateByUrl('/workspaces/new', { replaceUrl: true });
        return;
      }
      if (workspace.status !== 'running') return;
      const [agents, folders] = await firstValueFrom(
        forkJoin([
          this.api.workspacesControllerAgents(workspace.id),
          this.api.workspacesControllerFolders(workspace.id),
        ]),
      );
      if (this.workspace()?.id !== workspace.id) return;
      this.found.set(folders);
      this.agents.set(agents);
    } catch {
      this.unread.set(true);
    }
  }

  protected async turnOn(workspace: WorkspaceDto): Promise<void> {
    this.busy.set(true);
    try {
      await this.actions.turnOn(workspace);
      await this.load();
    } catch {
      this.unread.set(true);
    } finally {
      this.busy.set(false);
    }
  }

  protected go(agent: WorkspaceAgentDto): Promise<boolean> {
    if (!agent.version) return this.inTerminal(agent);
    const wish = this.wish().trim();
    if (wish) this.handoff.carry({ title: wish, text: wish, send: true });
    return this.router.navigate(['/workspaces', this.workspace()!.id, 'chats', 'new'], {
      replaceUrl: true,
      queryParams: {
        agent: agent.name,
        ...(this.where() === '/work' ? {} : { folder: this.where() }),
      },
    });
  }

  protected inTerminal(agent: WorkspaceAgentDto): Promise<boolean> {
    const run = !!agent.version;
    const folder = run ? this.where() : '/work';
    const wish = this.wish().trim();
    if (wish) this.handoff.carry({ title: wish, text: wish });
    return this.router.navigate(['/workspaces', this.workspace()!.id, 'terminal'], {
      replaceUrl: true,
      queryParams: {
        t: terminalFor(agent.name, folder),
        ...(folder === '/work' ? {} : { folder }),
      },
      state: { opening: { do: run ? 'run' : 'install', agent: agent.name } },
    });
  }
}
