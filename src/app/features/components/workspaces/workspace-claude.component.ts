import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { stateOfWorkspace } from '../../model/workspaces.models';
import { ClaudeCodeService, FOR_CLAUDE } from '../../service/claude-code.service';
import { WORKSPACE_ICONS } from './workspace-icons';

/** Where to open Claude Code. With one Workspace that sees an app, there is nothing to ask. */
@Component({
  selector: 'app-workspace-claude',
  imports: [RouterLink, FlPageHeader, FlErrorState, FlLoadingState, FlButton, FlIcon],
  providers: [WORKSPACE_ICONS],
  template: `
    <div class="fl-page max-w-[760px]">
      <fl-page-header
        title="Claude Code"
        [breadcrumb]="[{ label: 'Workspaces', link: '/workspaces' }, { label: 'Claude Code' }]"
      />
      @if (usable().length) {
        <div class="fl-cards">
          @for (workspace of usable(); track workspace.id) {
            <section class="fl-card" data-testid="place">
              <div class="fl-card__top">
                <span class="fl-disc fl-disc--{{ state(workspace).tone }}">
                  <fl-icon [name]="state(workspace).icon" [size]="20" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="fl-card__name">{{ workspace.name }}</span>
                  <span class="text-fl-caption text-fl-ink-muted">{{
                    state(workspace).label
                  }}</span>
                </span>
              </div>
              <div class="flex flex-wrap gap-2">
                @for (project of workspace.projects; track project.id) {
                  <span class="fl-can"
                    ><fl-icon name="lucideFolder" [size]="14" />{{ project.name }}</span
                  >
                } @empty {
                  <a
                    class="fl-can fl-can--link"
                    [routerLink]="['/workspaces', workspace.id, 'settings']"
                    [queryParams]="forClaude"
                    data-testid="choose-projects"
                    ><fl-icon name="lucideFolder" [size]="14" />Choose the projects it may see</a
                  >
                }
              </div>
              <button
                [flButton]="workspace.projects.length ? 'primary' : 'secondary'"
                class="fl-btn--touch"
                type="button"
                (click)="claude.openIn(workspace)"
                data-testid="open-claude"
              >
                <fl-icon name="lucideSquareTerminal" />Open
              </button>
            </section>
          }
        </div>
      } @else if (unread()) {
        <fl-error-state title="Flui did not answer" (retry)="load()" />
      } @else {
        <fl-loading-state [rows]="3" />
      }
    </div>
  `,
})
export class WorkspaceClaudeComponent {
  private readonly api = inject(WorkspacesService);
  private readonly router = inject(Router);
  protected readonly claude = inject(ClaudeCodeService);

  private readonly workspaces = signal<WorkspaceDto[]>([]);
  protected readonly unread = signal(false);
  protected readonly state = stateOfWorkspace;
  protected readonly forClaude = FOR_CLAUDE;
  protected readonly usable = computed(() =>
    this.workspaces().filter((w) => !w.blocked && w.status !== 'deleting'),
  );

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.unread.set(false);
    try {
      this.workspaces.set(await firstValueFrom(this.api.workspacesControllerList()));
    } catch {
      this.unread.set(true);
      return;
    }
    const [first, ...more] = this.usable();
    if (!first) {
      if (this.workspaces().length) {
        await this.router.navigateByUrl('/workspaces', { replaceUrl: true });
      } else {
        await this.router.navigate(['/workspaces/new'], {
          replaceUrl: true,
          queryParams: FOR_CLAUDE,
        });
      }
    } else if (!more.length && first.projects.length) await this.claude.openIn(first);
  }
}
