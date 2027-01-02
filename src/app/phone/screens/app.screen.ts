import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { poll } from '../../core/state/poll';
import { availabilityOf } from '../../features/model/application.models';
import { AppAutoscaling, AppRuntimeService } from '../../features/service/app-runtime.service';
import { ApplicationSnapshotsService } from '../../features/service/application-snapshots.service';
import { NotifyChoicesService } from '../../core/services/notify-choices.service';
import { NotifyDialogService } from '../../features/components/notify/notify-dialog.service';
import { ApplicationService } from '../../features/service/application.service';
import { ProblemPage } from '../../features/service/problem-page';
import { instanceLink, stackQuery } from '../../features/stacks/data/stack-links';
import { ToastService } from '../../shared/services/toast.service';
import { ConfirmService } from '../../ui/overlays/confirm';
import { FlIcon } from '../../ui/primitives/icon';
import { AppMeasures } from '../model/app-measures';
import { ChatStarter } from '../../features/service/chat-starter';
import { Condition, appNow, warns } from '../model/condition';
import { sayDuration, sayPercent } from '../model/usual';
import { sayDay } from '../model/words';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneReading, Reading } from '../ui/reading';
import { PhoneUnfinished } from '../ui/unfinished';
import { PhoneWaiting } from '../ui/waiting';

const LOOK_AGAIN_MS = 60_000;
const TROUBLED = new Set<Condition>(['down', 'unwell']);
const GOING = new Set(['running', 'degraded']);

@Component({
  selector: 'app-app-screen',
  imports: [PhoneWaiting, RouterLink, FlIcon, PhoneBar, PhoneReading, PhoneUnfinished],
  providers: [PHONE_ICONS, AppMeasures, ProblemPage],
  host: { class: 'fa-screen' },
  template: `
    <app-bar [title]="app()?.name ?? ''" back="/apps/applications" />
    <div class="fa-body">
      @if (app(); as app) {
        @if (app.catalogInstallId; as installId) {
          <app-phone-unfinished
            [installId]="installId"
            [canFinish]="mayRestart()"
            (finished)="load()"
          />
        }
        @if (told(); as told) {
          <div class="fa-state">
            <h2 class="fa-title fa-title--mid" [class]="tone()" data-testid="state">
              {{ now()!.word }}
            </h2>
            <a class="fa-btn" [routerLink]="base() + '/problems'" data-testid="problem"
              >See the problem</a
            >
          </div>
        }
        @if (going() && readings().length) {
          <app-reading [readings]="readings()" [label]="app.name" />
        } @else if (!told() && !unfinished()) {
          <div style="padding: 12px 24px 20px">
            @if (app.status !== 'running' || !startRefused()) {
              <div class="fa-figure fa-figure--huge" [class]="tone()" data-testid="state">
                {{ now()!.word }}
              </div>
            }
            @if (going() && measures.ready()) {
              <div class="fa-muted">Nothing measured yet</div>
            }
          </div>
          @if (going() && !measures.ready()) {
            <span class="fa-wait fa-wait--chart" role="status" aria-label="Loading"></span>
          }
        }
        @if (startRefused(); as why) {
          <p class="fa-note" style="margin: 0 24px" data-testid="start-refused">{{ why }}</p>
        }
        <ul class="fa-list" style="padding: 14px 24px 12px">
          @if (page.state() === 'here') {
            <li>
              <a class="fa-line" [routerLink]="base() + '/problems'" data-testid="problems">
                <span class="fa-line__text">Problems</span>
                <span
                  class="fa-line__value"
                  [class.fa-line__value--strong]="page.open().length"
                  [class]="page.open().length ? 'fa-warn' : ''"
                  >{{ page.open().length || 'None' }}</span
                >
                <fl-icon name="lucideChevronRight" [size]="18" />
              </a>
            </li>
          }
          <li>
            <a class="fa-line" [routerLink]="base() + '/copies'" data-testid="copies">
              <span class="fa-line__text">Copies</span>
              <span class="fa-line__value">{{ copies() }}</span>
              <fl-icon name="lucideChevronRight" [size]="18" />
            </a>
          </li>
          @if (app.lastDeployedAt) {
            <li>
              <a class="fa-line" [routerLink]="base() + '/revisions'" data-testid="version">
                <span class="fa-line__text">Version</span>
                <span class="fa-line__value">{{ day(app.lastDeployedAt) }}</span>
                <fl-icon name="lucideChevronRight" [size]="18" />
              </a>
            </li>
          }
          @if (app.notApplied) {
            <li>
              <a class="fa-line" [routerLink]="base() + '/overview'" data-testid="not-applied">
                <span class="fa-line__text">Saved, not running yet</span>
                <span class="fa-line__value fa-warn">See why</span>
                <fl-icon name="lucideChevronRight" [size]="18" />
              </a>
            </li>
          }
          @if (app.stackInstanceId) {
            <li>
              <a
                class="fa-line"
                [routerLink]="instanceLink(app.stackInstanceId)"
                [queryParams]="instanceQuery(app.projectId)"
                data-testid="instance"
              >
                <span class="fa-line__text">Temporary</span>
                <span class="fa-line__value">Goes with its instance</span>
                <fl-icon name="lucideChevronRight" [size]="18" />
              </a>
            </li>
          }
          @if (choices.available()) {
            <li>
              <button
                type="button"
                class="fa-line"
                (click)="notify.open('application', app.id)"
                data-testid="notify"
              >
                <span class="fa-line__text">Notifications</span>
                <fl-icon name="lucideChevronRight" [size]="18" />
              </button>
            </li>
          }
          <li>
            <a class="fa-line" [routerLink]="base() + '/overview'" data-testid="all">
              <span class="fa-line__text">All settings</span>
              <fl-icon name="lucideChevronRight" [size]="18" />
            </a>
          </li>
        </ul>
      } @else if (missing()) {
        <div class="fa-empty">
          <h2 class="fa-empty__title">This app could not be opened</h2>
          <button type="button" class="fa-btn" (click)="load()">Try again</button>
        </div>
      } @else {
        <app-waiting like="reading" />
      }
    </div>
    @if (app(); as app) {
      <div class="fa-foot">
        @if (app.status === 'stopped') {
          <button
            type="button"
            class="fa-btn fa-btn--grow"
            [disabled]="busy() || !!startRefused()"
            (click)="start()"
            data-testid="start"
          >
            Start
          </button>
        } @else if (mayRestart()) {
          <button
            type="button"
            class="fa-btn fa-btn--soft fa-btn--grow"
            [disabled]="busy() || !!startRefused()"
            (click)="restart()"
            data-testid="restart"
          >
            {{ runtime.savingRestart() ? 'Restarting' : 'Restart' }}
          </button>
        }
        <a class="fa-btn fa-btn--soft fa-btn--grow" [routerLink]="base() + '/logs'">Logs</a>
        @if (chat.ready()) {
          <button
            type="button"
            class="fa-btn fa-btn--grow"
            [class.fa-btn--soft]="told()"
            (click)="ask()"
            data-testid="ask"
          >
            Ask Flui
          </button>
        }
      </div>
    }
  `,
})
export class AppScreen {
  private readonly applications = inject(ApplicationService);
  private readonly snapshots = inject(ApplicationSnapshotsService);
  private readonly confirmer = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly runtime = inject(AppRuntimeService);
  protected readonly measures = inject(AppMeasures);
  protected readonly page = inject(ProblemPage);
  protected readonly chat = inject(ChatStarter);
  protected readonly choices = inject(NotifyChoicesService);
  protected readonly notify = inject(NotifyDialogService);

  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('id') ?? '')),
    { requireSync: true },
  );
  private readonly scaling = signal<AppAutoscaling | null>(null);
  protected readonly missing = signal(false);
  protected readonly busy = signal(false);
  protected readonly day = sayDay;
  protected readonly instanceLink = instanceLink;
  protected readonly instanceQuery = stackQuery;

  protected readonly base = computed(() => `/apps/applications/${this.id()}`);
  protected readonly app = computed(() => {
    const app = this.applications.selectedApplication();
    return app?.id === this.id() ? app : null;
  });
  protected readonly now = computed(() => {
    const app = this.app();
    if (!app) return null;
    return appNow(
      {
        id: app.id,
        name: app.name,
        status: app.status,
        clusterId: app.clusterId,
        createdAt: app.createdAt,
        components: [app],
        primaryComponentId: app.id,
      } as never,
      new Map(),
      this.page.open(),
    );
  });
  /** Something is wrong enough to be said before anything else. */
  protected readonly told = computed(() => TROUBLED.has(this.now()?.condition ?? 'well'));
  private readonly setup = viewChild(PhoneUnfinished);
  protected readonly unfinished = computed(
    () => !!this.setup()?.shown() || !!this.setup()?.underWay(),
  );
  protected readonly going = computed(() => GOING.has(this.app()?.status ?? ''));
  protected readonly tone = computed(() => {
    const now = this.now();
    if (!now || !this.told()) return '';
    return warns(now) ? 'fa-warn' : 'fa-bad';
  });
  protected readonly startRefused = computed(() => this.snapshots.startRefused(this.id()));
  protected readonly mayRestart = computed(
    () => this.going() && availabilityOf(this.app(), 'restart').state === 'available',
  );

  protected readonly copies = computed(() => {
    const now = this.runtime.runtime();
    const count = now?.appId === this.id() ? now.replicas.desired : this.app()?.replicas;
    if (count === null || count === undefined) return '';
    return this.scaling()?.enabled ? `${count}, automatic` : `${count}`;
  });

  protected readonly readings = computed<Reading[]>(() => {
    const points = this.measures.points();
    const all: (Omit<Reading, 'points'> & { id: keyof typeof points })[] = [
      { id: 'speed', label: 'Speed', say: sayDuration, high: 'Slower than usual', from: 0.3 },
      { id: 'errors', label: 'Errors', say: sayPercent, high: 'More than usual', from: 1 },
      { id: 'cpu', label: 'CPU', say: sayPercent, top: 100, high: 'Higher than usual', from: 50 },
      {
        id: 'memory',
        label: 'Memory',
        say: sayPercent,
        top: 100,
        high: 'Higher than usual',
        from: 50,
      },
    ];
    return all.flatMap((r) => (points[r.id] ? [{ ...r, points: points[r.id]! }] : []));
  });

  constructor() {
    const screen = inject(DestroyRef);
    effect(() => {
      this.id();
      untracked(() => {
        this.scaling.set(null);
        void this.load();
      });
    });
    poll(() => void this.load(), LOOK_AGAIN_MS, { destroyRef: screen });
    screen.onDestroy(() => this.runtime.clearRuntime());
  }

  protected async load(): Promise<void> {
    const id = this.id();
    this.missing.set(false);
    const app = await this.applications.getApplication(id).catch(() => null);
    if (id !== this.id()) return;
    if (!app) {
      this.missing.set(!this.app());
      return;
    }
    await Promise.allSettled([
      this.page.load({ kind: 'application', id }, false),
      this.measures.load(id),
      this.runtime.loadRuntime(id),
      this.runtime.autoscaling(id).then((a) => id === this.id() && this.scaling.set(a)),
    ]);
  }

  protected async restart(): Promise<void> {
    const app = this.app();
    if (!app) return;
    const sure = await this.confirmer.confirm({
      title: `Restart ${app.name}?`,
      body: 'Its copies restart one after the other.',
      confirmLabel: 'Restart',
    });
    if (!sure) return;
    await this.doing('Not restarted', async () => {
      if (await this.runtime.restart(app.id)) this.toast.showInfo('Restarting.');
    });
  }

  protected start(): Promise<void> {
    return this.doing('Not started', () => this.applications.startApplication(this.id()));
  }

  protected ask(): void {
    const problem = this.now()?.problem;
    const question = problem
      ? `${problem.title}. What should I do?`
      : `How is ${this.app()?.name} doing?`;
    if (!this.chat.start(question)) {
      this.toast.showInfo('Flui is still answering. Ask again in a moment.');
      return;
    }
    void this.router.navigateByUrl('/assistant');
  }

  private async doing(failed: string, work: () => Promise<unknown>): Promise<void> {
    this.busy.set(true);
    try {
      await work();
      await this.load();
    } catch (error) {
      const message = (error as Error).message || 'Try again in a moment.';
      this.toast.showError({ title: failed, message });
    } finally {
      this.busy.set(false);
    }
  }
}
