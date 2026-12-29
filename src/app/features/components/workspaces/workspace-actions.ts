import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { ConfirmService } from '../../../ui/overlays/confirm';

interface Busy {
  code?: string;
  running?: string[];
  jobs?: number;
}

const saidIn = (error: unknown): Busy | null =>
  error instanceof HttpErrorResponse ? (error.error as Busy | null) : null;

@Injectable({ providedIn: 'root' })
export class WorkspaceActions {
  private readonly api = inject(WorkspacesService);
  private readonly confirmer = inject(ConfirmService);

  turnOn(workspace: Pick<WorkspaceDto, 'id'>): Promise<unknown> {
    return firstValueFrom(this.api.workspacesControllerStart(workspace.id));
  }

  /** Whatever is running is named first, and ended only once its owner agrees. */
  async turnOff(workspace: Pick<WorkspaceDto, 'id' | 'name'>): Promise<void> {
    try {
      await firstValueFrom(this.api.workspacesControllerStop(workspace.id, {}));
    } catch (error) {
      const said = saidIn(error);
      if (said?.code !== 'WORKSPACE_BUSY') throw error;
      const { running = [], jobs = 0 } = said;
      const going = [...running, ...(jobs ? [jobs === 1 ? 'a job' : `${jobs} jobs`] : [])];
      const sure = await this.confirmer.confirm({
        title: `Turn off ${workspace.name}?`,
        body: going.length
          ? `This ends what is running now: ${going.join(', ')}.`
          : 'This ends what is running now.',
        confirmLabel: 'Turn off',
        destructive: true,
      });
      if (sure) {
        await firstValueFrom(this.api.workspacesControllerStop(workspace.id, { force: true }));
      }
    }
  }

  /** False when its owner chose to keep it. A Workspace that is off has none left. */
  async closeTerminal(id: string, terminal: string, name = terminal): Promise<boolean> {
    try {
      await firstValueFrom(this.api.workspacesControllerCloseTerminal(id, terminal, {}));
      return true;
    } catch (error) {
      const code = saidIn(error)?.code;
      if (code === 'WORKSPACE_IS_OFF') return true;
      if (code !== 'WORKSPACE_BUSY') throw error;
    }
    const sure = await this.confirmer.confirm({
      title: `Close ${name}?`,
      body: 'Something is still running in it, and this ends it.',
      confirmLabel: 'Close',
      destructive: true,
    });
    if (sure) {
      await firstValueFrom(
        this.api.workspacesControllerCloseTerminal(id, terminal, { force: true }),
      );
    }
    return sure;
  }
}
