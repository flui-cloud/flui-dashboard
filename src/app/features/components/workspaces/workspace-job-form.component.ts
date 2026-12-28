import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, forkJoin, of } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { WorkspaceJobDto } from '../../../core/api/model/workspaceJobDto';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { formatLocalDateTime } from '../../model/backup-activity';
import {
  FIRST_SCHEDULE,
  RHYTHMS,
  Schedule,
  clocksChangeBefore,
  readSchedule,
  writeSchedule,
} from '../../model/workspace-schedule';
import { describeCron, nextCronRun } from '../application/cron-text';
import { saidBy } from '../operators/operators.component';
import { WORKSPACE_ICONS } from './workspace-icons';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

@Component({
  selector: 'app-workspace-job-form',
  imports: [
    FormsModule,
    FlAlert,
    FlField,
    FlPageHeader,
    FlErrorState,
    FlLoadingState,
    FlButton,
    FlIcon,
  ],
  providers: [WORKSPACE_ICONS],
  template: `
    <div class="fl-page max-w-[760px]">
      @if (workspace(); as workspace) {
        <fl-page-header
          [title]="jobId ? 'Scheduled job' : 'New job'"
          [breadcrumb]="[
            { label: 'Workspaces', link: '/workspaces' },
            { label: workspace.name, link: '/workspaces/' + workspace.id },
            { label: 'Job' },
          ]"
        />
        <form class="flex flex-col gap-6" (ngSubmit)="save()">
          <fl-field label="Name" for="name">
            <div class="fl-input fl-input--lg">
              <input
                id="name"
                name="name"
                maxlength="60"
                autocomplete="off"
                placeholder="Morning report"
                [ngModel]="name()"
                (ngModelChange)="name.set($event)"
              />
            </div>
          </fl-field>

          <fl-field label="Command" for="command">
            <textarea
              class="fl-textarea fl-mono"
              id="command"
              name="command"
              rows="3"
              maxlength="4000"
              autocapitalize="off"
              autocorrect="off"
              spellcheck="false"
              placeholder="./report.sh"
              [ngModel]="command()"
              (ngModelChange)="command.set($event)"
            ></textarea>
          </fl-field>

          <section class="flex flex-col gap-3">
            <h2 class="m-0 text-fl-body-sm font-semibold">When</h2>
            <div class="flex flex-wrap gap-2" role="group" aria-label="When">
              @for (rhythm of rhythms; track rhythm.name) {
                <button
                  type="button"
                  class="fl-can fl-can--link"
                  [attr.aria-pressed]="schedule().rhythm === rhythm.name"
                  (click)="change({ rhythm: rhythm.name })"
                  [attr.data-testid]="'rhythm-' + rhythm.name"
                >
                  {{ rhythm.label }}
                </button>
              }
            </div>
            @if (schedule().rhythm === 'weekly') {
              <div class="flex flex-wrap gap-2" role="group" aria-label="Day">
                @for (day of days; track day; let at = $index) {
                  <button
                    type="button"
                    class="fl-can fl-can--link"
                    [attr.aria-pressed]="schedule().day === at"
                    (click)="change({ day: at })"
                  >
                    {{ day }}
                  </button>
                }
              </div>
            }
            @if (schedule().rhythm === 'custom') {
              <fl-field label="Schedule (cron)" for="cron" [hint]="words()">
                <div class="fl-input fl-input--lg">
                  <input
                    id="cron"
                    name="cron"
                    class="fl-mono"
                    autocomplete="off"
                    placeholder="0 9 * * 1-5"
                    [ngModel]="schedule().cron"
                    (ngModelChange)="change({ cron: $event })"
                  />
                </div>
              </fl-field>
            } @else {
              <fl-field
                [label]="schedule().rhythm === 'hourly' ? 'Minutes past the hour' : 'At'"
                for="time"
              >
                <div class="fl-input fl-input--lg max-w-[180px]">
                  @if (schedule().rhythm === 'hourly') {
                    <input
                      id="time"
                      name="minute"
                      type="number"
                      inputmode="numeric"
                      min="0"
                      max="59"
                      [ngModel]="minute()"
                      (ngModelChange)="setMinute($event)"
                    />
                  } @else {
                    <input
                      id="time"
                      name="time"
                      type="time"
                      [ngModel]="schedule().time"
                      (ngModelChange)="$event && change({ time: $event })"
                    />
                  }
                </div>
              </fl-field>
            }
            @if (next(); as at) {
              <span class="fl-can self-start" data-testid="next"
                ><fl-icon name="lucideCalendarClock" [size]="14" />Next {{ at }}</span
              >
            }
          </section>

          <details class="fl-more" data-testid="more">
            <summary><fl-icon class="is-chevron" name="lucideChevronRight" />More</summary>
            <div class="grid grid-cols-2 gap-3 pt-1">
              <fl-field label="Folder" for="folder">
                <div class="fl-input fl-input--lg">
                  <input
                    id="folder"
                    name="folder"
                    class="fl-mono"
                    autocapitalize="off"
                    autocomplete="off"
                    [ngModel]="folder()"
                    (ngModelChange)="folder.set($event)"
                  />
                </div>
              </fl-field>
              <fl-field label="Time zone" for="timezone">
                <div class="fl-input fl-input--lg">
                  <input
                    id="timezone"
                    name="timezone"
                    autocomplete="off"
                    [ngModel]="timezone()"
                    (ngModelChange)="timezone.set($event)"
                  />
                </div>
              </fl-field>
              <fl-field label="May start late by (min)" for="late">
                <div class="fl-input fl-input--lg">
                  <input
                    id="late"
                    name="late"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    max="720"
                    [ngModel]="late()"
                    (ngModelChange)="late.set($event)"
                  />
                </div>
              </fl-field>
              <fl-field label="Ends after (min)" for="limit">
                <div class="fl-input fl-input--lg">
                  <input
                    id="limit"
                    name="limit"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    max="720"
                    [ngModel]="limit()"
                    (ngModelChange)="limit.set($event)"
                  />
                </div>
              </fl-field>
            </div>
          </details>

          @if (problem(); as said) {
            <fl-alert tone="error" title="Not saved">{{ said }}</fl-alert>
          }
          <div class="flex flex-wrap gap-3">
            <button
              flButton="primary"
              class="fl-btn--touch flex-1 sm:flex-none"
              type="submit"
              [disabled]="!ready() || busy()"
              data-testid="save"
            >
              <fl-icon name="lucideCheck" />{{ jobId ? 'Save' : 'Schedule' }}
            </button>
            @if (jobId) {
              <button
                flButton
                class="fl-btn--touch"
                type="button"
                [disabled]="busy()"
                (click)="pause()"
                data-testid="pause"
              >
                <fl-icon [name]="enabled() ? 'lucidePause' : 'lucidePlay'" />{{
                  enabled() ? 'Pause' : 'Resume'
                }}
              </button>
              <button
                flButton="ghost"
                class="fl-btn--touch"
                [iconOnly]="true"
                type="button"
                aria-label="Delete this job"
                [disabled]="busy()"
                (click)="remove()"
                data-testid="delete"
              >
                <fl-icon name="lucideTrash2" [size]="18" />
              </button>
            }
          </div>
        </form>
      } @else if (unread()) {
        <fl-error-state title="Flui did not answer" (retry)="load()" />
      } @else {
        <fl-loading-state [rows]="6" />
      }
    </div>
  `,
})
export class WorkspaceJobFormComponent {
  private readonly api = inject(WorkspacesService);
  private readonly router = inject(Router);
  private readonly confirmer = inject(ConfirmService);
  private readonly params = inject(ActivatedRoute).snapshot.paramMap;
  private readonly id = this.params.get('id')!;

  protected readonly jobId = this.params.get('jobId');
  protected readonly rhythms = RHYTHMS;
  protected readonly days = DAYS;

  protected readonly workspace = signal<WorkspaceDto | null>(null);
  protected readonly unread = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected readonly name = signal('');
  protected readonly command = signal('');
  protected readonly schedule = signal<Schedule>(FIRST_SCHEDULE);
  protected readonly timezone = signal(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  protected readonly folder = signal('/work');
  protected readonly late = signal(30);
  protected readonly limit = signal(60);
  protected readonly enabled = signal(true);

  private readonly cron = computed(() => writeSchedule(this.schedule()));
  protected readonly minute = computed(() => Number(this.schedule().time.split(':')[1]));
  protected readonly words = computed(() => describeCron(this.cron()));
  protected readonly next = computed(() => {
    const zone = this.timezone().trim();
    const at = this.enabled() ? nextCronRun(this.cron(), zone) : null;
    return at && !clocksChangeBefore(at, zone) ? formatLocalDateTime(at.toISOString()) : null;
  });
  protected readonly ready = computed(
    () => !!this.name().trim() && !!this.command().trim() && !!this.cron(),
  );

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.unread.set(false);
    try {
      const [workspace, jobs] = await firstValueFrom(
        forkJoin([
          this.api.workspacesControllerOne(this.id),
          this.jobId ? this.api.workspacesControllerListJobs(this.id) : of([]),
        ]),
      );
      const mine = jobs.find((job) => job.id === this.jobId);
      if (this.jobId && !mine) return void (await this.back());
      if (mine) this.show(mine);
      this.workspace.set(workspace);
    } catch {
      this.unread.set(true);
    }
  }

  private show(job: WorkspaceJobDto): void {
    this.name.set(job.name);
    this.command.set(job.command ?? '');
    this.schedule.set(readSchedule(job.schedule));
    this.timezone.set(job.timezone);
    this.folder.set(job.folder);
    this.late.set(job.lateMinutes);
    this.limit.set(job.timeoutMinutes);
    this.enabled.set(job.enabled);
  }

  protected change(part: Partial<Schedule>): void {
    this.schedule.update((now) => {
      const next = { ...now, ...part };
      return part.rhythm === 'custom' ? { ...next, cron: writeSchedule(now) } : next;
    });
  }

  protected setMinute(value: number | null): void {
    const minute = Math.min(59, Math.max(0, Math.floor(Number(value) || 0)));
    this.change({
      time: `${this.schedule().time.split(':')[0]}:${String(minute).padStart(2, '0')}`,
    });
  }

  protected save(): Promise<void> {
    if (!this.ready()) return Promise.resolve();
    const job = {
      name: this.name().trim(),
      command: this.command().trim(),
      folder: this.folder().trim() || '/work',
      schedule: this.cron(),
      timezone: this.timezone().trim(),
      lateMinutes: Number(this.late()),
      timeoutMinutes: Number(this.limit()),
    };
    return this.doing(() =>
      firstValueFrom(
        this.jobId
          ? this.api.workspacesControllerUpdateJob(this.id, this.jobId, job)
          : this.api.workspacesControllerCreateJob(this.id, job),
      ),
    );
  }

  protected pause(): Promise<void> {
    return this.doing(() =>
      firstValueFrom(
        this.api.workspacesControllerUpdateJob(this.id, this.jobId!, { enabled: !this.enabled() }),
      ),
    );
  }

  protected async remove(): Promise<void> {
    const sure = await this.confirmer.confirm({
      title: `Delete ${this.name()}?`,
      body: 'It will not run again. What it already did stays.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (sure) {
      await this.doing(() =>
        firstValueFrom(this.api.workspacesControllerRemoveJob(this.id, this.jobId!)),
      );
    }
  }

  private back(): Promise<boolean> {
    return this.router.navigate(['/workspaces', this.id], { replaceUrl: true });
  }

  private async doing(work: () => Promise<unknown>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.problem.set(null);
    try {
      await work();
      await this.back();
    } catch (error) {
      this.problem.set(saidBy(error));
    } finally {
      this.busy.set(false);
    }
  }
}
