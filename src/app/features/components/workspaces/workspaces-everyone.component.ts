import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { InstallationWorkspaceDto } from '../../../core/api/model/installationWorkspaceDto';
import { whenBack } from '../../../core/state/when-back';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { stateOfWorkspace } from '../../model/workspaces.models';
import { saidBy } from '../operators/operators.component';
import { WORKSPACE_ICONS } from './workspace-icons';

/** Whose each one is and whether it is on. What is in it stays its owner's. */
@Component({
  selector: 'app-workspaces-everyone',
  imports: [FlAlert, FlPageHeader, FlEmptyState, FlErrorState, FlLoadingState, FlButton, FlIcon],
  providers: [WORKSPACE_ICONS],
  template: `
    <div class="fl-page max-w-[760px]">
      <fl-page-header
        title="Everyone's"
        [breadcrumb]="[{ label: 'Workspaces', link: '/workspaces' }, { label: 'Everyone' }]"
      />
      @if (problem(); as said) {
        <fl-alert tone="error" title="That did not work">{{ said }}</fl-alert>
      }
      @if (all(); as list) {
        @if (list.length) {
          <ul class="fl-card fl-rows m-0 list-none !gap-0 !p-0">
            @for (one of list; track one.id) {
              @let state = shown(one);
              <li class="fl-row-link" data-testid="one">
                <span class="fl-disc fl-disc--{{ state.tone }}">
                  <fl-icon
                    [name]="state.icon"
                    [size]="18"
                    [class.is-turning]="state.tone === 'progress'"
                  />
                </span>
                <span class="fl-row-link__text">
                  <span class="block truncate font-medium">{{ one.name }}</span>
                  <span class="fl-row-link__note block truncate"
                    >{{ state.label }} · {{ one.owner ?? 'Nobody' }}</span
                  >
                </span>
                @if (one.sizeHeld === false) {
                  <button
                    flButton="ghost"
                    size="sm"
                    [iconOnly]="true"
                    type="button"
                    class="fl-btn--touch"
                    aria-label="Its size is not enforced"
                    (click)="unheld(one)"
                    data-testid="unheld"
                  >
                    <fl-icon name="lucideHardDrive" class="text-fl-warning" />
                  </button>
                }
                <button
                  [flButton]="one.blocked ? 'primary' : 'secondary'"
                  class="fl-btn--touch"
                  type="button"
                  [disabled]="busy() === one.id"
                  (click)="flip(one)"
                  data-testid="flip"
                >
                  <fl-icon [name]="one.blocked ? 'lucidePlay' : 'lucideLock'" />{{
                    one.blocked ? 'Allow' : 'Block'
                  }}
                </button>
              </li>
            }
          </ul>
        } @else {
          <fl-empty-state icon="lucideSquareTerminal" title="Nobody has one yet" />
        }
      } @else if (unread()) {
        <fl-error-state title="Flui did not answer" (retry)="load()" />
      } @else {
        <fl-loading-state [rows]="4" />
      }
    </div>
  `,
})
export class WorkspacesEveryoneComponent {
  private readonly api = inject(WorkspacesService);
  private readonly confirmer = inject(ConfirmService);

  protected readonly all = signal<InstallationWorkspaceDto[] | null>(null);
  protected readonly unread = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly shown = stateOfWorkspace;

  constructor() {
    whenBack(() => this.load());
    void this.load();
  }

  protected async load(): Promise<void> {
    try {
      this.all.set(await firstValueFrom(this.api.workspacesControllerAll()));
      this.unread.set(false);
    } catch {
      this.unread.set(true);
    }
  }

  protected async unheld(one: InstallationWorkspaceDto): Promise<void> {
    await this.confirmer.confirm({
      title: 'Its size is not enforced',
      body: `The disk of this server cannot hold ${one.name} to the size it was given, so it can fill the disk that applications use too. Servers added with a disk of their own for local storage enforce it.`,
      confirmLabel: 'OK',
    });
  }

  protected async flip(one: InstallationWorkspaceDto): Promise<void> {
    if (!one.blocked) {
      const sure = await this.confirmer.confirm({
        title: `Block ${one.name}?`,
        body: 'What is running in it ends now, and it stays off until you allow it again. Its files are kept.',
        confirmLabel: 'Block',
        destructive: true,
      });
      if (!sure) return;
    }
    this.busy.set(one.id);
    this.problem.set(null);
    try {
      await firstValueFrom(
        one.blocked
          ? this.api.workspacesControllerUnblock(one.id)
          : this.api.workspacesControllerBlock(one.id),
      );
    } catch (error) {
      this.problem.set(saidBy(error));
    }
    await this.load();
    this.busy.set(null);
  }
}
