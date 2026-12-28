import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceAgentDto } from '../../../core/api/model/workspaceAgentDto';
import { WorkspaceFolderDto } from '../../../core/api/model/workspaceFolderDto';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlIcon } from '../../../ui/primitives/icon';
import { lastPart, terminalFor } from '../../model/workspaces.models';
import { WORKSPACE_ICONS } from './workspace-icons';

/** Installing and signing in both happen in the terminal, by the person's own hand. */
@Component({
  selector: 'app-workspace-agents',
  imports: [FlErrorState, FlLoadingState, FlIcon],
  providers: [WORKSPACE_ICONS],
  host: { class: 'flex flex-col gap-2' },
  template: `
    <h2 class="m-0 text-fl-section-title">Coding agents</h2>
    @if (folders().length > 1) {
      <div class="flex flex-wrap gap-2" role="group" aria-label="Work in">
        @for (folder of folders(); track folder.path) {
          <button
            type="button"
            class="fl-can fl-can--link"
            [attr.aria-pressed]="where() === folder.path"
            (click)="where.set(folder.path)"
            data-testid="folder"
          >
            <fl-icon
              [name]="folder.repository ? 'lucideGitBranch' : 'lucideFolder'"
              [size]="14"
            />{{ folder.name }}
          </button>
        }
      </div>
    }
    @if (agents(); as list) {
      <div class="fl-choices">
        @for (agent of list; track agent.name) {
          <button
            type="button"
            class="fl-choice"
            [class.fl-choice--quiet]="!agent.version"
            [attr.aria-label]="(agent.version ? 'Start ' : 'Install ') + agent.label"
            (click)="open(agent)"
            [attr.data-testid]="'agent-' + agent.name"
          >
            <fl-icon [name]="agent.version ? 'lucidePlay' : 'lucideDownload'" [size]="20" />
            <span>
              <span class="block font-semibold">{{ agent.label }}</span>
              <span class="fl-row-link__note">{{ agent.version ?? 'Install' }}</span>
            </span>
          </button>
        }
      </div>
    } @else if (unread()) {
      <fl-error-state title="Could not look inside" [compact]="true" (retry)="load()" />
    } @else {
      <fl-loading-state [rows]="2" />
    }
  `,
})
export class WorkspaceAgentsComponent implements OnInit {
  private readonly api = inject(WorkspacesService);
  private readonly router = inject(Router);

  readonly workspaceId = input.required<string>();

  protected readonly agents = signal<WorkspaceAgentDto[] | null>(null);
  protected readonly found = signal<WorkspaceFolderDto[]>([]);
  protected readonly where = signal('/work');
  protected readonly unread = signal(false);
  protected readonly folders = computed(() => [
    { path: '/work', name: 'All files', repository: false },
    ...this.found().map((folder) => ({ ...folder, name: lastPart(folder.path) })),
  ]);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.unread.set(false);
    try {
      const [agents, folders] = await firstValueFrom(
        forkJoin([
          this.api.workspacesControllerAgents(this.workspaceId()),
          this.api.workspacesControllerFolders(this.workspaceId()),
        ]),
      );
      this.found.set(folders);
      this.agents.set(agents);
    } catch {
      this.unread.set(true);
    }
  }

  protected open(agent: WorkspaceAgentDto): Promise<boolean> {
    const run = !!agent.version;
    const folder = run ? this.where() : '/work';
    return this.router.navigate(['/workspaces', this.workspaceId(), 'terminal'], {
      queryParams: {
        t: run ? terminalFor(agent.name, folder) : `install-${agent.name}`,
        ...(folder === '/work' ? {} : { folder }),
      },
      state: { opening: { do: run ? 'run' : 'install', agent: agent.name } },
    });
  }
}
