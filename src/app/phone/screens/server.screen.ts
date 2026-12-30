import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { ApplicationMetricsService } from '../../core/api/api/applicationMetrics.service';
import { ClusterMetricsLogsService } from '../../core/api/api/clusterMetricsLogs.service';
import { ServerMetricsHistoryDto } from '../../core/api/model/serverMetricsHistoryDto';
import { poll } from '../../core/state/poll';
import { ProblemPage } from '../../features/service/problem-page';
import { ToastService } from '../../shared/services/toast.service';
import { FlIcon } from '../../ui/primitives/icon';
import { ChatStarter } from '../../features/service/chat-starter';
import { appLink, serverLink } from '../model/condition';
import { NowStore } from '../model/now.store';
import { sayPercent } from '../model/usual';
import { sayGigabytes } from '../model/words';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneReading, Reading } from '../ui/reading';
import { PhoneWaiting } from '../ui/waiting';

const DAY_MS = 24 * 60 * 60_000;
const LOOK_AGAIN_MS = 60_000;
const SHOWN = 5;

const MEASURES = [
  { id: 'memory', label: 'Memory', field: 'memory_percent' },
  { id: 'cpu', label: 'CPU', field: 'cpu_percent' },
  { id: 'disk', label: 'Disk', field: 'disk_percent' },
] as const;

@Component({
  selector: 'app-server-screen',
  imports: [PhoneWaiting, RouterLink, FlIcon, PhoneBar, PhoneReading],
  providers: [PHONE_ICONS, ProblemPage],
  host: { class: 'fa-screen' },
  template: `
    <app-bar [title]="name()" back="/monitor" />
    <div class="fa-body">
      @if (readings().length) {
        <app-reading [readings]="readings()" [label]="name()" [span]="day" />
      } @else if (ready()) {
        <div class="fa-empty">
          <span class="fa-disc fa-disc--large"
            ><fl-icon [name]="unread() ? 'lucideCloudOff' : 'lucideActivity'" [size]="32"
          /></span>
          <h2 class="fa-empty__title">
            {{ unread() ? 'Flui did not answer' : 'Nothing measured yet' }}
          </h2>
          <button type="button" class="fa-btn fa-btn--soft" (click)="load()">Try again</button>
        </div>
      } @else {
        <app-waiting like="reading" />
      }
      @if (users().length || page.state() === 'here') {
        <ul class="fa-list" style="padding: 14px 24px 12px">
          @if (page.state() === 'here') {
            <li>
              <a class="fa-line" [routerLink]="problems()" data-testid="problems">
                <span class="fa-line__text">
                  <span>Problems</span>
                  @if (page.open()[0]; as first) {
                    <span
                      class="fa-line__note"
                      [class]="first.severity === 'critical' ? 'fa-bad' : 'fa-warn'"
                      >{{ first.short }}</span
                    >
                  }
                </span>
                @if (!page.open().length) {
                  <span class="fa-line__value">None</span>
                }
                <fl-icon name="lucideChevronRight" [size]="18" />
              </a>
            </li>
          }
          @for (app of users(); track app.id) {
            <li>
              <a class="fa-line" [routerLink]="app.link" data-testid="user">
                <span class="fa-line__text"
                  ><span class="fa-line__name">{{ app.name }}</span></span
                >
                <span class="fa-line__value">{{ app.memory }}</span>
                <fl-icon name="lucideChevronRight" [size]="18" />
              </a>
            </li>
          }
        </ul>
      }
    </div>
    <div class="fa-foot">
      <a class="fa-btn fa-btn--soft fa-btn--grow" [routerLink]="['/cluster', cluster()]">Details</a>
      @if (chat.ready()) {
        <button type="button" class="fa-btn fa-btn--grow" (click)="ask()">Ask Flui</button>
      }
    </div>
  `,
})
export class ServerScreen {
  private readonly history = inject(ClusterMetricsLogsService);
  private readonly metrics = inject(ApplicationMetricsService);
  private readonly now = inject(NowStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly chat = inject(ChatStarter);
  protected readonly page = inject(ProblemPage);
  private readonly params = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((p) => ({ cluster: p.get('cluster') ?? '', name: p.get('name') ?? '' })),
    ),
    { requireSync: true },
  );

  protected readonly day = DAY_MS;
  protected readonly name = computed(() => this.params().name);
  protected readonly cluster = computed(() => this.params().cluster);
  protected readonly problems = computed(
    () => `${serverLink({ clusterId: this.cluster(), node: this.name() })}/problems`,
  );
  protected readonly ready = signal(false);
  protected readonly unread = signal(false);
  private readonly reporting = signal<readonly ServerMetricsHistoryDto[]>([]);
  private readonly measured = computed(() => {
    const servers = this.reporting();
    const own = servers.find((s) => [s.instance, s.server_id].includes(this.name()));
    return (own ?? (this.alone() && servers.length === 1 ? servers[0] : null))?.data_points ?? [];
  });
  private readonly usage = signal<ReadonlyMap<string, number>>(new Map());

  protected readonly readings = computed<Reading[]>(() =>
    MEASURES.flatMap(({ id, label, field }) => {
      const points = this.measured().map((p) => ({
        at: Date.parse(p.datetime),
        value: p[field] ?? null,
      }));
      if (!points.some((p) => p.value !== null)) return [];
      return [
        { id, label, points, say: sayPercent, top: 100, from: 50, high: 'Higher than usual' },
      ];
    }),
  );

  private readonly alone = computed(
    () => this.now.servers().filter((s) => s.clusterId === this.cluster()).length === 1,
  );
  /** What an app uses is known for the whole cluster: it is this server's only when there is one. */
  protected readonly users = computed(() => {
    if (!this.alone()) return [];
    return this.now
      .apps()
      .flatMap((app) => {
        const bytes = this.usage().get(app.id);
        return bytes ? [{ ...app, bytes, memory: sayGigabytes(bytes), link: appLink(app.id) }] : [];
      })
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, SHOWN);
  });

  constructor() {
    const screen = inject(DestroyRef);
    if (!this.now.ready()) void this.now.load();
    effect(() => {
      this.cluster();
      untracked(() => {
        this.reporting.set([]);
        this.usage.set(new Map());
        this.ready.set(false);
        void this.load();
      });
    });
    poll(() => void this.load(), LOOK_AGAIN_MS, { destroyRef: screen });
  }

  protected async load(): Promise<void> {
    const end = Date.now();
    const cluster = this.cluster();
    void this.page.load({ kind: 'server', cluster, name: this.name() }, false);
    const [history, apps] = await Promise.allSettled([
      firstValueFrom(
        this.history.serverMetricsControllerGetClusterMetricsHistory(
          cluster,
          new Date(end - DAY_MS).toISOString(),
          new Date(end).toISOString(),
          '10m',
        ),
      ),
      firstValueFrom(this.metrics.applicationMetricsControllerGetClusterAppsMetrics(cluster)),
    ]);
    if (cluster !== this.cluster()) return;
    this.unread.set(history.status === 'rejected');
    if (history.status === 'fulfilled') {
      this.reporting.set(history.value.servers);
    }
    if (apps.status === 'fulfilled') {
      this.usage.set(
        new Map(apps.value.applications.map((a) => [a.app_id, a.memory.usage_bytes ?? 0])),
      );
    }
    this.ready.set(true);
  }

  protected ask(): void {
    const problem = this.page.open()[0];
    const question = problem
      ? `${problem.title}. What should I do?`
      : `How is the server ${this.name()} doing?`;
    if (!this.chat.start(question)) {
      this.toast.showInfo('Flui is still answering. Ask again in a moment.');
      return;
    }
    void this.router.navigateByUrl('/assistant');
  }
}
