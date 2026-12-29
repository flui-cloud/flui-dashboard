import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { WorkspacesService } from '../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../core/api/model/workspaceDto';
import { WorkspaceOptionsDto } from '../../core/api/model/workspaceOptionsDto';
import { SandboxService } from '../../core/services/sandbox.service';
import { terminalFor } from '../model/workspaces.models';
import { Handoff, WorkspaceHandoffService } from './workspace-handoff.service';

/** In the address of the pages on the way there, so a reload does not lose where it leads. */
export const FOR_CLAUDE = { for: 'claude' };

/**
 * The way from the chat to Claude Code in the person's own Workspace, where
 * they are signed in to it themselves. The chat never speaks through that
 * sign-in: only its maker's own program does.
 */
@Injectable({ providedIn: 'root' })
export class ClaudeCodeService {
  private readonly api = inject(WorkspacesService);
  private readonly handoff = inject(WorkspaceHandoffService);
  private readonly sandbox = inject(SandboxService);
  private readonly router = inject(Router);
  private options: Promise<WorkspaceOptionsDto | null> | null = null;

  /** Whether this person can have a Workspace here at all. */
  readonly offered = signal(false);

  async look(): Promise<void> {
    if (this.sandbox.guest()) return;
    const options = await this.read();
    this.offered.set(!!options?.allowed && options.max > 0);
  }

  go(carried: Handoff | null): Promise<boolean> {
    if (carried) this.handoff.carry(carried);
    else this.handoff.drop();
    return this.router.navigateByUrl('/workspaces/claude');
  }

  /**
   * Its conversation in Flui where a plan is let in, its own terminal otherwise:
   * there it is installed the first time, and joined where it is open already.
   */
  async openIn({ id }: Pick<WorkspaceDto, 'id'>): Promise<boolean> {
    if ((await this.read())?.claudePlanInChat) {
      return this.router.navigate(['/workspaces', id, 'chats', 'new'], {
        replaceUrl: true,
        queryParams: { agent: 'claude' },
      });
    }
    return this.router.navigate(['/workspaces', id, 'terminal'], {
      replaceUrl: true,
      queryParams: { t: terminalFor('claude') },
      state: { opening: { do: 'run', agent: 'claude' } },
    });
  }

  private read(): Promise<WorkspaceOptionsDto | null> {
    this.options ??= firstValueFrom(this.api.workspacesControllerOptions()).catch(() => {
      this.options = null;
      return null;
    });
    return this.options;
  }
}
