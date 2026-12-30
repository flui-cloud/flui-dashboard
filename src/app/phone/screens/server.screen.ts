import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { ApplicationMetricsService } from '../../core/api/api/applicationMetrics.service';
import { LogsService } from '../../core/api/api/logs.service';
import { poll } from '../../core/state/poll';
import { LogEvent, LogRange, spanOf } from '../../features/model/log.models';
import { ChatStarter } from '../../features/service/chat-starter';
import { ProblemPage } from '../../features/service/problem-page';
import { ServerMeasures } from '../../features/service/server-measures';
import { SIGN_IN_RANGES } from '../../features/service/sign-ins';
import { ToastService } from '../../shared/services/toast.service';
import { FlIcon } from '../../ui/primitives/icon';
import { appLink, serverLink } from '../model/condition';
import { NowStore } from '../model/now.store';
import { sayGigabytes } from '../model/words';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneLogEvent } from '../ui/log-event';
import { PhoneWaiting } from '../ui/waiting';

const LOOK_AGAIN_MS = 60_000;
const SHOWN = 5;

/** One server: how loaded it is, what happened to it, and what it wrote. */
@Component({
  selector: 'app-server-screen',
  imports: [PhoneWaiting, RouterLink, FlIcon, PhoneBar, PhoneLogEvent],
  providers: [PHONE_ICONS, ProblemPage, ServerMeasures],
  host: { class: 'fa-screen fa-screen--ground' },
  template: `
    <app-bar [title]="name()" back="/monitor" />
    <div class="fa-chips" role="group" aria-label="How far back">
      @for (one of ranges; track one.value) {
        <button
          type="button"
          class="fa-chip"
          [attr.aria-pressed]="range() === one.value"
          (click)="look(one.value)"
          [attr.data-testid]="'range-' + one.value"
        >
          {{ one.label }}
        </button>
      }
    </div>
    <div class="fa-body fa-body--cards">
      @if (measures.lanes().length) {
        <div class="fa-card fa-card--rows">
          @for (lane of measures.lanes(); track lane.id) {
            <div class="fa-lane" data-testid="lane">
              <span class="fa-line__text">
                <span class="fa-line__name--strong">{{ lane.label }}</span>
                <span class="fa-line__note" [class.fa-warn]="lane.note"
                  >{{ lane.now }}%{{ lane.note ? ', ' + lane.note : '' }}</span
                >
              </span>
              <svg
                viewBox="0 0 600 40"
                preserveAspectRatio="none"
                role="img"
                [attr.aria-label]="lane.label + ', now ' + lane.now + '%'"
              >
                <polygon [attr.points]="lane.area" />
                <polyline [attr.points]="lane.line" vector-effect="non-scaling-stroke" />
              </svg>
            </div>
          }
        </div>
      } @else if (ready()) {
        <div class="fa-card" data-testid="unmeasured">
          <span class="fa-disc fa-disc--square"
            ><fl-icon [name]="measures.failed() ? 'lucideCloudOff' : 'lucideActivity'" [size]="24"
          /></span>
          <h2 class="fa-card__title" style="margin-top: 16px">
            {{ measures.failed() ? 'Flui did not answer' : 'Nothing measured yet' }}
          </h2>
          <div class="fa-card__acts">
            <button type="button" class="fa-btn fa-btn--soft fa-btn--grow" (click)="load()">
              Try again
            </button>
          </div>
        </div>
      } @else {
        <app-waiting like="card" />
      }
      @if (runs()) {
        @if (happened().length) {
          <h2 class="fa-heading">What happened</h2>
          <div class="fa-card fa-card--rows">
            <ul class="fa-list">
              @for (event of happened(); track event.kind + event.id) {
                <li><app-log-event [event]="event" [named]="false" /></li>
              }
            </ul>
          </div>
        }
        <div class="fa-card fa-card--rows">
          <ul class="fa-list">
            <li>
              <a class="fa-line" [routerLink]="problems()" data-testid="problems">
                <fl-icon name="lucideTriangleAlert" [size]="20" />
                <span class="fa-line__text">Problems</span>
                @if (page.open().length; as n) {
                  <span
                    class="fa-line__value"
                    [class]="page.open()[0].severity === 'critical' ? 'fa-bad' : 'fa-warn'"
                    >{{ n }}</span
                  >
                } @else {
                  <span class="fa-line__value">None</span>
                }
                <fl-icon name="lucideChevronRight" [size]="18" />
              </a>
            </li>
            @if (measures.id(); as id) {
              <li>
                <a
                  class="fa-line"
                  routerLink="/logs"
                  [queryParams]="{ source: 'server/' + id, range: range() }"
                  data-testid="lines"
                >
                  <fl-icon name="lucideScrollText" [size]="20" />
                  <span class="fa-line__text">See the lines</span>
                  <fl-icon name="lucideChevronRight" [size]="18" />
                </a>
              </li>
            }
          </ul>
        </div>
      }
      @if (users().length) {
        <h2 class="fa-heading">Apps using memory</h2>
        <div class="fa-card fa-card--rows">
          <ul class="fa-list">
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
        </div>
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
  private readonly logs = inject(LogsService);
  private readonly metrics = inject(ApplicationMetricsService);
  private readonly now = inject(NowStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly chat = inject(ChatStarter);
  protected readonly page = inject(ProblemPage);
  protected readonly measures = inject(ServerMeasures);
  private readonly params = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((p) => ({ cluster: p.get('cluster') ?? '', name: p.get('name') ?? '' })),
    ),
    { requireSync: true },
  );
  private asked = 0;

  protected readonly ranges = SIGN_IN_RANGES;
  protected readonly range = signal<LogRange>('1h');
  protected readonly name = computed(() => this.params().name);
  protected readonly cluster = computed(() => this.params().cluster);
  protected readonly problems = computed(
    () => `${serverLink({ clusterId: this.cluster(), node: this.name() })}/problems`,
  );
  protected readonly ready = signal(false);
  protected readonly happened = signal<readonly LogEvent[]>([]);
  /** Whoever hears of its problems reads its lines too. */
  protected readonly runs = computed(() => this.page.state() === 'here');
  private readonly usage = signal<ReadonlyMap<string, number>>(new Map());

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
      this.params();
      this.alone();
      untracked(() => {
        this.measures.clear();
        this.happened.set([]);
        this.usage.set(new Map());
        this.ready.set(false);
        void this.load();
      });
    });
    poll(() => void this.load(), LOOK_AGAIN_MS, { destroyRef: screen });
  }

  protected look(range: LogRange): void {
    this.range.set(range);
    void this.load();
  }

  protected async load(): Promise<void> {
    const mine = ++this.asked;
    const [cluster, name] = [this.cluster(), this.name()];
    const over = spanOf(this.range());
    void this.page.load({ kind: 'server', cluster, name }, false);
    const [, events, apps] = await Promise.allSettled([
      this.measures.load(cluster, [name], over, this.alone()),
      firstValueFrom(
        this.logs.logsControllerHappened(
          undefined,
          [name],
          undefined,
          cluster,
          over.from,
          undefined,
        ),
      ),
      firstValueFrom(this.metrics.applicationMetricsControllerGetClusterAppsMetrics(cluster)),
    ]);
    if (mine !== this.asked) return;
    this.happened.set(events.status === 'fulfilled' ? events.value.events.slice(0, SHOWN) : []);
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
