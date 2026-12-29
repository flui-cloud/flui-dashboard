import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, firstValueFrom, forkJoin, of } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { WorkspaceOptionsDto } from '../../../core/api/model/workspaceOptionsDto';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { ClaudeCodeService, FOR_CLAUDE } from '../../service/claude-code.service';
import { saidBy } from '../operators/operators.component';
import {
  AgentKeyProjectsService,
  SelectableProject,
} from '../settings/agent-keys/agent-key-projects.service';
import { WORKSPACE_ICONS } from './workspace-icons';

const IDLE = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 240, label: '4 hours' },
];
const FILES = [5, 10, 20, 50];

@Component({
  selector: 'app-workspace-form',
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
      <fl-page-header [title]="id ? 'Settings' : 'New Workspace'" [breadcrumb]="crumbs()" />

      @if (options(); as choices) {
        <form class="flex flex-col gap-6" (ngSubmit)="save()">
          <fl-field label="Name" for="name">
            <div class="fl-input fl-input--lg">
              <input
                id="name"
                name="name"
                maxlength="60"
                autocomplete="off"
                placeholder="My Workspace"
                [ngModel]="name()"
                (ngModelChange)="name.set($event)"
              />
            </div>
          </fl-field>

          <section class="flex flex-col gap-2">
            <h2 class="m-0 text-fl-body-sm font-semibold">Power</h2>
            <div class="fl-choices" role="group" aria-label="Power">
              @for (option of choices.sizes; track option.name) {
                <button
                  type="button"
                  class="fl-choice"
                  [attr.aria-pressed]="size() === option.name"
                  (click)="size.set(option.name)"
                  [attr.data-testid]="'size-' + option.name"
                >
                  <span class="text-fl-body font-semibold">{{ option.label }}</span>
                  <span class="flex flex-wrap gap-x-3 gap-y-1">
                    <span class="inline-flex items-center gap-1"
                      ><fl-icon name="lucideMemoryStick" [size]="14" />{{
                        option.memoryMi / 1024
                      }}
                      GB</span
                    >
                    <span class="inline-flex items-center gap-1"
                      ><fl-icon name="lucideCpu" [size]="14" />{{ option.cpus }} CPU</span
                    >
                  </span>
                </button>
              }
            </div>
          </section>

          @if (!id && clusters().length > 1) {
            <section class="flex flex-col gap-2">
              <h2 class="m-0 text-fl-body-sm font-semibold">Where</h2>
              <div class="flex flex-wrap gap-2" role="group" aria-label="Where">
                @for (cluster of clusters(); track cluster.id) {
                  <button
                    type="button"
                    class="fl-can fl-can--link"
                    [attr.aria-pressed]="clusterId() === cluster.id"
                    (click)="clusterId.set(cluster.id)"
                  >
                    {{ cluster.name }}
                  </button>
                }
              </div>
            </section>
          } @else if (!id && clusters()[0]; as only) {
            <section class="flex flex-col gap-2" data-testid="where">
              <h2 class="m-0 text-fl-body-sm font-semibold">Where</h2>
              <p class="m-0 inline-flex items-center gap-1.5 text-fl-body-sm text-fl-ink-muted">
                <fl-icon name="lucideServer" [size]="14" />{{ only.name }}
              </p>
            </section>
          } @else if (!id) {
            <fl-alert tone="warning" title="No cluster can run it yet">
              {{
                options()?.allowed
                  ? 'A new cluster needs a few minutes. If this stays, ask whoever runs this installation.'
                  : 'Ask an administrator for permission to create apps.'
              }}
            </fl-alert>
          }

          @if (projects().length) {
            <section class="flex flex-col gap-2" data-testid="projects">
              <h2 class="m-0 text-fl-body-sm font-semibold">Projects its agents may use</h2>
              <div class="flex flex-wrap gap-2" role="group" aria-label="Projects">
                @for (project of projects(); track project.id) {
                  <button
                    type="button"
                    class="fl-can fl-can--link"
                    [attr.aria-pressed]="projectIds().includes(project.id)"
                    (click)="flip(project.id)"
                    data-testid="project"
                  >
                    <fl-icon name="lucideFolder" [size]="14" />{{ project.name }}
                  </button>
                }
              </div>
              @if (forClaude && !projectIds().length) {
                <p class="m-0 text-fl-caption text-fl-ink-muted" data-testid="no-project">
                  Without one, Claude Code does not see your apps.
                </p>
              }
            </section>
          }

          <details class="fl-more" data-testid="more">
            <summary><fl-icon class="is-chevron" name="lucideChevronRight" />More</summary>
            <div class="flex flex-col gap-5 pt-1">
              <section class="flex flex-col gap-2">
                <h2 class="m-0 text-fl-body-sm font-semibold">Turns off when unused for</h2>
                <div class="flex flex-wrap gap-2" role="group" aria-label="Turns off after">
                  @for (option of idleChoices(); track option.minutes) {
                    <button
                      type="button"
                      class="fl-can fl-can--link"
                      [attr.aria-pressed]="!keepOn() && idle() === option.minutes"
                      (click)="rest(option.minutes)"
                    >
                      {{ option.label }}
                    </button>
                  }
                  <button
                    type="button"
                    class="fl-can fl-can--link"
                    [attr.aria-pressed]="keepOn()"
                    (click)="keepOn.set(true)"
                    data-testid="keep-on"
                  >
                    Never
                  </button>
                </div>
                @if (keepOn()) {
                  <p class="m-0 text-fl-caption text-fl-ink-muted">
                    It uses memory all the time. Only needed when a program inside keeps its own
                    timer.
                  </p>
                }
              </section>
              @if (!id) {
                <section class="flex flex-col gap-2">
                  <h2 class="m-0 text-fl-body-sm font-semibold">Room for files</h2>
                  <div class="flex flex-wrap gap-2" role="group" aria-label="Room for files">
                    @for (gb of filesChoices; track gb) {
                      <button
                        type="button"
                        class="fl-can fl-can--link"
                        [attr.aria-pressed]="filesGb() === gb"
                        (click)="filesGb.set(gb)"
                      >
                        {{ gb }} GB
                      </button>
                    }
                  </div>
                </section>
              }
            </div>
          </details>

          @if (problem(); as said) {
            <fl-alert tone="error" title="Not saved">{{ said }}</fl-alert>
          }
          <div class="flex gap-3">
            <button
              flButton="primary"
              class="fl-btn--touch flex-1 sm:flex-none"
              type="submit"
              [disabled]="!ready() || busy()"
              data-testid="save"
            >
              <fl-icon name="lucideCheck" />{{ id ? 'Save' : 'Create' }}
            </button>
            @if (id) {
              <button
                flButton="ghost"
                class="fl-btn--touch"
                type="button"
                [disabled]="busy()"
                (click)="remove()"
                data-testid="delete"
              >
                <fl-icon name="lucideTrash2" />Delete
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
export class WorkspaceFormComponent {
  private readonly api = inject(WorkspacesService);
  private readonly projectsApi = inject(AgentKeyProjectsService);
  private readonly router = inject(Router);
  private readonly confirmer = inject(ConfirmService);
  private readonly claude = inject(ClaudeCodeService);

  private readonly route = inject(ActivatedRoute).snapshot;
  protected readonly id = this.route.paramMap.get('id');
  protected readonly filesChoices = FILES;

  protected readonly options = signal<WorkspaceOptionsDto | null>(null);
  protected readonly projects = signal<SelectableProject[]>([]);
  protected readonly unread = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);

  /** On the way there from the chat, which this page is a step of. */
  protected readonly forClaude = this.route.queryParamMap.get('for') === FOR_CLAUDE.for;

  private readonly before = signal('');
  protected readonly name = signal('');
  protected readonly size = signal<WorkspaceDto.SizeEnum>('small');
  protected readonly clusterId = signal('');
  protected readonly projectIds = signal<string[]>([]);
  protected readonly idle = signal(30);
  protected readonly keepOn = signal(false);
  protected readonly filesGb = signal(10);

  protected readonly clusters = computed(
    () => this.options()?.clusters.filter((c) => c.ready) ?? [],
  );
  protected readonly idleChoices = computed(() => {
    const minutes = this.idle();
    if (IDLE.some((o) => o.minutes === minutes)) return IDLE;
    return [...IDLE, { minutes, label: `${minutes} min` }].sort((a, b) => a.minutes - b.minutes);
  });
  protected readonly ready = computed(
    () => !!this.name().trim() && (!!this.id || !!this.clusterId()),
  );
  protected readonly crumbs = computed(() =>
    this.id
      ? [
          { label: 'Workspaces', link: '/workspaces' },
          { label: this.before() || 'Workspace', link: `/workspaces/${this.id}` },
          { label: 'Settings' },
        ]
      : [{ label: 'Workspaces', link: '/workspaces' }, { label: 'New' }],
  );

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.unread.set(false);
    try {
      const [options, projects, all] = await firstValueFrom(
        forkJoin([
          this.api.workspacesControllerOptions(),
          this.projectsApi.list().pipe(catchError(() => of([]))),
          this.id ? this.api.workspacesControllerList() : of([]),
        ]),
      );
      const mine = all.find((w) => w.id === this.id);
      if (this.id && !mine) {
        await this.router.navigateByUrl('/workspaces', { replaceUrl: true });
        return;
      }
      this.projects.set(projects);
      if (mine) this.show(mine);
      this.options.set(options);
      this.clusterId.set(this.clusters()[0]?.id ?? '');
    } catch {
      this.unread.set(true);
    }
  }

  private show(workspace: WorkspaceDto): void {
    this.before.set(workspace.name);
    this.name.set(workspace.name);
    this.size.set(workspace.size);
    this.projectIds.set(workspace.projects.map((p) => p.id));
    this.idle.set(workspace.idleMinutes);
    this.keepOn.set(workspace.keepOn);
    const known = new Set(this.projects().map((p) => p.id));
    this.projects.update((now) => [...now, ...workspace.projects.filter((p) => !known.has(p.id))]);
  }

  protected flip(id: string): void {
    this.projectIds.update((now) =>
      now.includes(id) ? now.filter((one) => one !== id) : [...now, id],
    );
  }

  protected rest(minutes: number): void {
    this.keepOn.set(false);
    this.idle.set(minutes);
  }

  protected async save(): Promise<void> {
    if (!this.ready() || this.busy()) return;
    const settings = {
      name: this.name().trim(),
      size: this.size(),
      idleMinutes: this.idle(),
      keepOn: this.keepOn(),
      projectIds: this.projectIds(),
    };
    await this.doing(async () => {
      const { id } = await firstValueFrom(
        this.id
          ? this.api.workspacesControllerUpdate(this.id, settings)
          : this.api.workspacesControllerCreate({
              ...settings,
              clusterId: this.clusterId(),
              filesGb: this.filesGb(),
            }),
      );
      if (this.forClaude) await this.claude.openIn({ id });
      else await this.router.navigate(['/workspaces', id], { replaceUrl: true });
    });
  }

  protected async remove(): Promise<void> {
    const name = this.before();
    const sure = await this.confirmer.confirm({
      title: `Delete ${name}?`,
      body: 'Its files, its sign-ins and its scheduled jobs go for good. Backups already made stay.',
      confirmLabel: 'Delete',
      destructive: true,
      typeToConfirm: name,
    });
    if (!sure) return;
    await this.doing(async () => {
      await firstValueFrom(this.api.workspacesControllerRemove(this.id!, { name }));
      await this.router.navigateByUrl('/workspaces', { replaceUrl: true });
    });
  }

  private async doing(work: () => Promise<unknown>): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      await work();
    } catch (error) {
      this.problem.set(saidBy(error));
    } finally {
      this.busy.set(false);
    }
  }
}
