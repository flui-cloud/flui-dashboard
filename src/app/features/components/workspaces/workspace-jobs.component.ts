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
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { WorkspaceJobDto } from '../../../core/api/model/workspaceJobDto';
import { WorkspaceJobRunDto } from '../../../core/api/model/workspaceJobRunDto';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { formatRelativeTime } from '../../model/backup-activity';
import { Shown } from '../../model/operators.models';
import { shownRun } from '../../model/workspaces.models';
import { describeCron } from '../application/cron-text';
import { saidBy } from '../operators/operators.component';
import { WORKSPACE_ICONS } from './workspace-icons';

const RUNS_SHOWN = 8;
const HELD: Shown = { tone: 'neutral', label: 'Paused', icon: 'lucidePause' };
const WAITING: Shown = { tone: 'neutral', label: 'Waiting', icon: 'lucideCalendarClock' };

@Component({
  selector: 'app-workspace-jobs',
  imports: [RouterLink, FlAlert, FlErrorState, FlLoadingState, FlButton, FlIcon],
  providers: [WORKSPACE_ICONS],
  host: { class: 'flex flex-col gap-2' },
  template: `
    <div class="flex min-h-11 items-center gap-2">
      <h2 class="m-0 flex-1 text-fl-section-title">Scheduled jobs</h2>
      @if (jobs()?.length) {
        <button
          flButton="ghost"
          class="fl-btn--touch"
          type="button"
          [disabled]="busy()"
          (click)="hold()"
          data-testid="hold"
        >
          <fl-icon [name]="workspace().jobsPaused ? 'lucidePlay' : 'lucidePause'" />{{
            workspace().jobsPaused ? 'Resume' : 'Pause all'
          }}
        </button>
        <a
          flButton
          class="fl-btn--touch"
          [iconOnly]="true"
          [routerLink]="['/workspaces', workspace().id, 'jobs', 'new']"
          aria-label="New job"
          data-testid="new-job"
          ><fl-icon name="lucidePlus" [size]="18"
        /></a>
      }
    </div>
    @if (problem(); as said) {
      <fl-alert tone="error" title="That did not work">{{ said }}</fl-alert>
    }
    @if (shown(); as list) {
      @if (list.length) {
        <ul class="fl-card fl-rows m-0 list-none !gap-0 !p-0">
          @for (job of list; track job.id) {
            <li>
              <a
                class="fl-row-link"
                [routerLink]="['/workspaces', workspace().id, 'jobs', job.id]"
                data-testid="job"
              >
                <span class="fl-disc fl-disc--{{ job.state.tone }}">
                  <fl-icon
                    [name]="job.state.icon"
                    [size]="18"
                    [class.is-turning]="job.state.icon === 'lucideLoaderCircle'"
                  />
                </span>
                <span class="fl-row-link__text">
                  <span class="block truncate font-medium">{{ job.name }}</span>
                  <span class="fl-row-link__note block truncate">{{ job.when }}</span>
                </span>
                <span class="fl-row-link__note fl-num whitespace-nowrap">{{ job.next }}</span>
              </a>
            </li>
          }
        </ul>
        @if (runs().length) {
          <details class="fl-more" data-testid="runs">
            <summary><fl-icon class="is-chevron" name="lucideChevronRight" />Lately</summary>
            <ul class="fl-card fl-rows m-0 list-none !gap-0 !p-0">
              @for (run of runs(); track run.id) {
                <li class="fl-row-link">
                  <span class="fl-disc fl-disc--{{ run.state.tone }}">
                    <fl-icon [name]="run.state.icon" [size]="18" />
                  </span>
                  <span class="fl-row-link__text">
                    <span class="block truncate font-medium">{{ run.name }}</span>
                    <span class="fl-row-link__note block">{{ run.state.label }}</span>
                  </span>
                  <time
                    class="fl-row-link__note fl-num whitespace-nowrap"
                    [attr.datetime]="run.at"
                    >{{ run.since }}</time
                  >
                </li>
              }
            </ul>
          </details>
        }
      } @else {
        <a
          class="fl-choice fl-choice--quiet w-full !min-h-0 !flex-row !items-center no-underline"
          [routerLink]="['/workspaces', workspace().id, 'jobs', 'new']"
          data-testid="new-job"
        >
          <fl-icon name="lucideCalendarClock" [size]="20" />
          <span class="flex-1">Run something on a schedule</span>
          <fl-icon name="lucidePlus" />
        </a>
      }
    } @else if (unread()) {
      <fl-error-state title="Could not read the jobs" [compact]="true" (retry)="load()" />
    } @else {
      <fl-loading-state [rows]="2" />
    }
  `,
})
export class WorkspaceJobsComponent {
  private readonly api = inject(WorkspacesService);

  readonly workspace = input.required<WorkspaceDto>();
  readonly changed = output<void>();

  protected readonly jobs = signal<WorkspaceJobDto[] | null>(null);
  protected readonly lately = signal<WorkspaceJobRunDto[]>([]);
  protected readonly unread = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected readonly shown = computed(
    () =>
      this.jobs()?.map((job) => {
        const held = !job.enabled || this.workspace().jobsPaused || this.workspace().blocked;
        return {
          id: job.id,
          name: job.name,
          when: describeCron(job.schedule),
          state: held ? HELD : job.last ? shownRun(job.last) : WAITING,
          next: held || !job.nextAt ? '' : formatRelativeTime(job.nextAt),
        };
      }) ?? null,
  );
  protected readonly runs = computed(() =>
    this.lately()
      .slice(0, RUNS_SHOWN)
      .map((run) => ({
        id: run.id,
        name: run.jobName,
        state: shownRun(run),
        at: run.dueAt,
        since: formatRelativeTime(run.dueAt),
      })),
  );

  constructor() {
    // Read again each time the page around it does.
    effect(() => {
      this.workspace();
      untracked(() => void this.load());
    });
  }

  protected async load(): Promise<void> {
    const id = this.workspace().id;
    try {
      const [jobs, runs] = await firstValueFrom(
        forkJoin([
          this.api.workspacesControllerListJobs(id),
          this.api.workspacesControllerListRuns(id),
        ]),
      );
      this.jobs.set(jobs);
      this.lately.set(runs);
      this.unread.set(false);
    } catch {
      this.unread.set(true);
    }
  }

  protected async hold(): Promise<void> {
    const { id, jobsPaused } = this.workspace();
    this.busy.set(true);
    this.problem.set(null);
    try {
      await firstValueFrom(
        jobsPaused
          ? this.api.workspacesControllerResumeJobs(id)
          : this.api.workspacesControllerPauseJobs(id),
      );
      this.changed.emit();
    } catch (error) {
      this.problem.set(saidBy(error));
    } finally {
      this.busy.set(false);
    }
  }
}
