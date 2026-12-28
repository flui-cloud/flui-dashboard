import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceCopyDto } from '../../../core/api/model/workspaceCopyDto';
import { WorkspaceDestinationDto } from '../../../core/api/model/workspaceDestinationDto';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { formatRelativeTime } from '../../model/backup-activity';
import { formatBytes } from '../../model/backup.models';
import { shownCopy } from '../../model/workspaces.models';
import { saidBy } from '../operators/operators.component';
import { WORKSPACE_ICONS } from './workspace-icons';

const LOOK_AGAIN_MS = 3_000;

@Component({
  selector: 'app-workspace-backups',
  imports: [FlAlert, FlErrorState, FlLoadingState, FlButton, FlIcon],
  providers: [WORKSPACE_ICONS],
  host: { class: 'flex flex-col gap-2' },
  template: `
    <h2 class="m-0 flex min-h-11 items-center text-fl-section-title">File backups</h2>
    @if (problem(); as said) {
      <fl-alert tone="error" title="That did not work">{{ said }}</fl-alert>
    }
    @if (destinations(); as places) {
      @if (!places.length && !copies().length) {
        <div class="fl-card !flex-row items-center" data-testid="no-place">
          <span class="fl-disc fl-disc--warning"
            ><fl-icon name="lucideTriangleAlert" [size]="20"
          /></span>
          <span class="text-fl-body-sm">No place to keep backups yet</span>
        </div>
      } @else {
        <div class="fl-card">
          <div class="fl-card__top">
            <span class="fl-disc fl-disc--{{ state().tone }}">
              <fl-icon
                [name]="state().icon"
                [size]="20"
                [class.is-turning]="state().tone === 'progress'"
              />
            </span>
            <span class="min-w-0 flex-1">
              <span class="fl-card__name">{{ state().label }}</span>
              @if (state().note) {
                <span class="text-fl-caption text-fl-ink-muted">{{ state().note }}</span>
              }
            </span>
            @if (workspace().backupDestinationId) {
              <button
                flButton
                class="fl-btn--touch"
                type="button"
                [disabled]="busy() || going()"
                (click)="take()"
                data-testid="take"
              >
                <fl-icon name="lucideArchive" />Now
              </button>
            }
          </div>
          <div class="flex flex-wrap gap-2" role="group" aria-label="Every day to">
            <button
              type="button"
              class="fl-can fl-can--link"
              [attr.aria-pressed]="!workspace().backupDestinationId"
              [disabled]="busy()"
              (click)="keep(null)"
              data-testid="none"
            >
              Off
            </button>
            @for (place of places; track place.id) {
              <button
                type="button"
                class="fl-can fl-can--link"
                [attr.aria-pressed]="workspace().backupDestinationId === place.id"
                [disabled]="busy()"
                (click)="keep(place.id)"
                data-testid="place"
              >
                <fl-icon name="lucideHardDrive" [size]="14" />{{ place.name }}
              </button>
            }
          </div>
        </div>
        @if (copies().length) {
          <details class="fl-more" data-testid="copies">
            <summary>
              <fl-icon class="is-chevron" name="lucideChevronRight" />{{ copies().length }} saved
            </summary>
            <ul class="fl-card fl-rows m-0 list-none !gap-0 !p-0">
              @for (copy of copies(); track copy.id) {
                <li class="fl-row-link">
                  <span class="fl-disc fl-disc--{{ copy.state.tone }}">
                    <fl-icon
                      [name]="copy.state.icon"
                      [size]="18"
                      [class.is-turning]="copy.state.tone === 'progress'"
                    />
                  </span>
                  <span class="fl-row-link__text">
                    <span class="block truncate font-medium">{{ copy.since }}</span>
                    <span class="fl-row-link__note block truncate">{{ copy.note }}</span>
                  </span>
                  @if (copy.whole) {
                    <button
                      flButton="ghost"
                      class="fl-btn--touch"
                      [iconOnly]="true"
                      type="button"
                      aria-label="Bring these files back"
                      title="Bring these files back"
                      [disabled]="busy()"
                      (click)="bringBack(copy.id)"
                      data-testid="bring-back"
                    >
                      <fl-icon name="lucideArchiveRestore" [size]="18" />
                    </button>
                  }
                  @if (!copy.going) {
                    <button
                      flButton="ghost"
                      class="fl-btn--touch"
                      [iconOnly]="true"
                      type="button"
                      aria-label="Delete this backup"
                      title="Delete this backup"
                      [disabled]="busy()"
                      (click)="forget(copy.id)"
                      data-testid="forget"
                    >
                      <fl-icon name="lucideTrash2" [size]="18" />
                    </button>
                  }
                </li>
              }
            </ul>
          </details>
        }
      }
    } @else if (unread()) {
      <fl-error-state title="Could not read the backups" [compact]="true" (retry)="load()" />
    } @else {
      <fl-loading-state [rows]="2" />
    }
  `,
})
export class WorkspaceBackupsComponent {
  private readonly api = inject(WorkspacesService);
  private readonly confirmer = inject(ConfirmService);
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly workspace = input.required<WorkspaceDto>();
  readonly changed = output<void>();

  protected readonly destinations = signal<WorkspaceDestinationDto[] | null>(null);
  private readonly kept = signal<WorkspaceCopyDto[]>([]);
  protected readonly unread = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected readonly copies = computed(() =>
    this.kept().map((copy) => ({
      id: copy.id,
      state: shownCopy(copy),
      whole: copy.status === 'done' && copy.broughtBack !== 'running',
      going: copy.status === 'running' || copy.broughtBack === 'running',
      since: formatRelativeTime(copy.createdAt),
      note:
        copy.broughtBack === 'done'
          ? `Back in ${copy.broughtBackTo}`
          : copy.status === 'done'
            ? [
                copy.workspaceId ? null : copy.workspaceName,
                copy.sizeBytes ? formatBytes(copy.sizeBytes) : null,
                copy.destination,
              ]
                .filter(Boolean)
                .join(' · ')
            : shownCopy(copy).label,
    })),
  );
  protected readonly going = computed(() => this.kept().some((c) => c.status === 'running'));
  protected readonly state = computed(() => {
    const { backupDestinationId, lastBackupAt, lastBackupError } = this.workspace();
    const note = lastBackupAt ? formatRelativeTime(lastBackupAt) : '';
    if (this.going()) {
      return { tone: 'progress', icon: 'lucideLoaderCircle', label: 'Saving your files', note };
    }
    if (!backupDestinationId) {
      return { tone: 'neutral', icon: 'lucideCircleMinus', label: 'Not backed up', note };
    }
    if (lastBackupError) {
      return { tone: 'error', icon: 'lucideCircleX', label: 'The last one failed', note };
    }
    return lastBackupAt
      ? { tone: 'success', icon: 'lucideCheck', label: 'Backed up', note }
      : { tone: 'neutral', icon: 'lucideClock', label: 'Every day', note };
  });

  constructor() {
    effect((onCleanup) => {
      this.workspace();
      untracked(() => void this.load());
      onCleanup(() => clearTimeout(this.timer));
    });
  }

  protected async load(): Promise<void> {
    clearTimeout(this.timer);
    try {
      const [destinations, copies] = await firstValueFrom(
        forkJoin([
          this.api.workspacesControllerDestinations(),
          this.api.workspacesControllerListCopies(),
        ]),
      );
      const wasGoing = this.going();
      // A backup outlives its Workspace: those of a deleted one can still come back here.
      this.kept.set(copies.filter((c) => !c.workspaceId || c.workspaceId === this.workspace().id));
      this.destinations.set(destinations);
      this.unread.set(false);
      if (wasGoing && !this.going()) this.changed.emit();
    } catch {
      this.unread.set(true);
    }
    if (this.copies().some((c) => c.going)) {
      this.timer = setTimeout(() => void this.load(), LOOK_AGAIN_MS);
    }
  }

  protected keep(destinationId: string | null): Promise<void> {
    return this.doing(() =>
      firstValueFrom(
        this.api.workspacesControllerKeepCopies(this.workspace().id, { destinationId }),
      ),
    );
  }

  protected take(): Promise<void> {
    return this.doing(() =>
      firstValueFrom(this.api.workspacesControllerTakeCopy(this.workspace().id)),
    );
  }

  protected bringBack(copyId: string): Promise<void> {
    return this.doing(() =>
      firstValueFrom(this.api.workspacesControllerBringBack(this.workspace().id, copyId)),
    );
  }

  protected async forget(copyId: string): Promise<void> {
    const sure = await this.confirmer.confirm({
      title: 'Delete this backup?',
      body: 'These files cannot be brought back afterwards.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (sure) {
      await this.doing(() => firstValueFrom(this.api.workspacesControllerForgetCopy(copyId)));
    }
  }

  private async doing(work: () => Promise<unknown>): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      await work();
      this.changed.emit();
      await this.load();
    } catch (error) {
      this.problem.set(saidBy(error));
    } finally {
      this.busy.set(false);
    }
  }
}
