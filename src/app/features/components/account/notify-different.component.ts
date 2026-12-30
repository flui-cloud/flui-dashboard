import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideFolder, lucidePackage, lucidePlus } from '@ng-icons/lucide';
import { firstValueFrom } from 'rxjs';
import { NotifyAbout, NotifyChoicesService } from '../../../core/services/notify-choices.service';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { NotifyDialogService } from '../notify/notify-dialog.service';
import { AgentKeyApplicationsService } from '../settings/agent-keys/agent-key-applications.service';
import { AgentKeyProjectsService } from '../settings/agent-keys/agent-key-projects.service';

interface Pick {
  readonly id: string;
  readonly name: string;
}

/** The apps and projects a person hears about more, or less, than everything else. */
@Component({
  selector: 'app-notify-different',
  imports: [FlButton, FlIcon, FlPanel],
  providers: [provideIcons({ lucideFolder, lucidePackage, lucidePlus })],
  template: `
    <fl-panel title="Different for" [flush]="true">
      @if (notify.available()) {
        <button
          panelActions
          flButton="ghost"
          size="sm"
          type="button"
          [attr.aria-expanded]="adding()"
          (click)="add()"
          data-testid="different-add"
        >
          <fl-icon name="lucidePlus" [size]="14" /> Add
        </button>
      }
      @if (adding()) {
        <div class="fl-told__line">
          <span class="fl-select-wrap flex-1">
            <select
              class="fl-select"
              aria-label="An application or a project"
              [disabled]="!apps()"
              (change)="picked($event)"
              data-testid="different-pick"
            >
              <option value="">{{ apps() ? 'Choose one' : 'Looking…' }}</option>
              @if (apps()?.length) {
                <optgroup label="Applications">
                  @for (app of apps(); track app.id) {
                    <option [value]="'application:' + app.id">{{ app.name }}</option>
                  }
                </optgroup>
              }
              @if (projects().length) {
                <optgroup label="Projects">
                  @for (project of projects(); track project.id) {
                    <option [value]="'project:' + project.id">{{ project.name }}</option>
                  }
                </optgroup>
              }
            </select>
          </span>
        </div>
      }
      <ul class="fl-rows">
        @for (one of notify.chosen(); track one.id) {
          <li>
            <button
              type="button"
              class="fl-told__line fl-told__line--open"
              (click)="open(one.about, one.id)"
              data-testid="notify-choice"
            >
              <fl-icon
                [name]="one.about === 'project' ? 'lucideFolder' : 'lucidePackage'"
                [size]="18"
              />
              <span class="fl-told__about">{{ one.name }}</span>
              <span class="fl-told__value">{{ levels[one.level] }}</span>
            </button>
          </li>
        } @empty {
          @if (!adding()) {
            <li class="fl-told__line fl-told__hint" data-testid="different-none">
              Silence one app, or follow one somebody shared with you.
            </li>
          }
        }
      </ul>
    </fl-panel>
  `,
})
export class NotifyDifferentComponent implements OnInit {
  private readonly appList = inject(AgentKeyApplicationsService);
  private readonly projectList = inject(AgentKeyProjectsService);
  private readonly dialog = inject(NotifyDialogService);
  protected readonly notify = inject(NotifyChoicesService);

  protected readonly adding = signal(false);
  private readonly allApps = signal<readonly Pick[] | null>(null);
  private readonly allProjects = signal<readonly Pick[]>([]);
  private readonly taken = computed(() => new Set(this.notify.chosen().map((one) => one.id)));
  protected readonly apps = computed(
    () => this.allApps()?.filter(({ id }) => !this.taken().has(id)) ?? null,
  );
  protected readonly projects = computed(() =>
    this.allProjects().filter(({ id }) => !this.taken().has(id)),
  );
  protected readonly levels = { all: 'All', important: 'Important', nothing: 'Nothing' };

  ngOnInit(): void {
    void this.notify.load().catch(() => undefined);
  }

  protected add(): void {
    this.adding.update((open) => !open);
    if (this.adding() && !this.allApps()) void this.look();
  }

  protected picked(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const [about, id] = select.value.split(':');
    if (!id) return;
    this.adding.set(false);
    this.open(about as NotifyAbout, id);
  }

  protected open(about: NotifyAbout, id: string): void {
    void this.dialog.open(about, id);
  }

  private async look(): Promise<void> {
    const [apps, projects] = await Promise.all([
      firstValueFrom(this.appList.list()).catch(() => []),
      firstValueFrom(this.projectList.list()).catch(() => []),
    ]);
    const byName = (a: Pick, b: Pick) => a.name.localeCompare(b.name);
    this.allProjects.set([...projects].sort(byName));
    this.allApps.set(apps.filter((app) => app.category === 'user').sort(byName));
  }
}
