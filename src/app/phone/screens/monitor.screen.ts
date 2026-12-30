import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { monitorItems } from '../../layout/console/phone-nav';
import { ConsoleNav } from '../../layout/console/console-nav';
import { ClusterService } from '../../features/service/cluster.service';
import { memoryLevel } from '../../features/model/installation-now.models';
import { problemsLink } from '../../features/model/problem.models';
import { FlIcon } from '../../ui/primitives/icon';
import { clustersNow } from '../model/clusters-now';
import { serverLink } from '../model/condition';
import { NowStore } from '../model/now.store';
import { sayDuration, timesUsual } from '../model/usual';
import { PhoneBar } from '../ui/bar';
import { PhoneChart } from '../ui/chart';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneWaiting } from '../ui/waiting';

@Component({
  selector: 'app-monitor-screen',
  imports: [PhoneWaiting, RouterLink, FlIcon, PhoneBar, PhoneChart],
  providers: [PHONE_ICONS],
  host: { class: 'fa-screen fa-screen--ground' },
  template: `
    <app-bar title="Monitor" />
    <div class="fa-body fa-body--cards">
      @if (now.unread()) {
        <div class="fa-empty">
          <span class="fa-disc fa-disc--large fa-disc--warn"
            ><fl-icon name="lucideCloudOff" [size]="32"
          /></span>
          <h2 class="fa-empty__title">Flui did not answer</h2>
          <button type="button" class="fa-btn" (click)="now.load()">Try again</button>
        </div>
      } @else if (!now.ready()) {
        <app-waiting like="cards" />
      } @else {
        @if (now.known() === 'partly') {
          <p class="fa-note" role="status" data-testid="partly">
            Flui cannot see everything right now.
          </p>
        }
        @for (app of unwell(); track app.id) {
          @if (app.slowness) {
            <a class="fa-card fa-card--bleed" [routerLink]="app.link" data-testid="trouble">
              <span class="fa-card__inset">
                <span class="fa-line__name fa-line__name--strong">{{ app.name }}</span>
                <span class="fa-figure fa-warn">{{ app.speed }}</span>
                <span class="fa-muted">{{ app.times }}</span>
              </span>
              <app-phone-chart [points]="app.points" [usual]="app.slowness.usual" [height]="148" />
            </a>
          } @else {
            <a class="fa-card" [routerLink]="app.link" data-testid="trouble">
              <span class="fa-line__name fa-line__name--strong">{{ app.name }}</span>
              <span
                [class]="
                  (app.problem ? 'fa-card__title' : 'fa-figure') +
                  (app.warns ? ' fa-warn' : ' fa-bad')
                "
                >{{ app.word }}</span
              >
            </a>
          }
        }
        @for (problem of now.elsewhere(); track problem.id) {
          <a class="fa-card" [routerLink]="link(problem)" data-testid="trouble">
            <span class="fa-line__name fa-line__name--strong">{{ problem.subjectName }}</span>
            <span class="fa-card__title fa-bad">{{ problem.short }}</span>
          </a>
        }

        @if (now.apps().length) {
          <a class="fa-card fa-card--rows" routerLink="/apps/applications" data-testid="apps">
            <span class="fa-line">
              @if (now.well().length) {
                <span class="fa-disc fa-disc--good"
                  ><fl-icon name="lucideCheck" [size]="18"
                /></span>
              }
              <span class="fa-line__text fa-line__name--strong">{{ wellSays() }}</span>
              <fl-icon name="lucideChevronRight" [size]="20" />
            </span>
          </a>
        } @else {
          <div class="fa-card">
            <span class="fa-disc fa-disc--square fa-disc--soft"
              ><fl-icon name="lucideRocket" [size]="24"
            /></span>
            <h2 class="fa-card__title">No apps yet</h2>
            <div class="fa-card__acts">
              <a class="fa-btn fa-btn--grow" routerLink="/apps/deploy/new">Deploy an app</a>
            </div>
          </div>
        }

        @if (clusters(); as all) {
          <a class="fa-card fa-card--rows" routerLink="/cluster" data-testid="clusters">
            <span class="fa-line">
              <span class="fa-disc" [class]="all.well ? 'fa-disc--good' : 'fa-disc--warn'"
                ><fl-icon [name]="all.well ? 'lucideCheck' : 'lucideTriangleAlert'" [size]="18"
              /></span>
              <span class="fa-line__text fa-line__name--strong">{{ all.says }}</span>
              <fl-icon name="lucideChevronRight" [size]="20" />
            </span>
          </a>
        }

        @if (logs()) {
          <a class="fa-card fa-card--rows" routerLink="/logs" data-testid="logs">
            <span class="fa-line">
              <span class="fa-disc"><fl-icon name="lucideScrollText" [size]="16" /></span>
              <span class="fa-line__text fa-line__name--strong">Logs</span>
              <fl-icon name="lucideChevronRight" [size]="20" />
            </span>
          </a>
        }

        @if (servers().length) {
          <section class="fa-card" aria-labelledby="fa-servers">
            <h2 id="fa-servers" class="fa-heading" style="margin: -4px 0 14px">Server memory</h2>
            <div class="fa-servers">
              @for (server of servers(); track server.link) {
                <a
                  class="fa-server"
                  [routerLink]="server.link"
                  [attr.aria-label]="server.aria"
                  data-testid="server"
                >
                  <span class="fa-server__well">
                    <span
                      class="fa-server__level fa-server__level--{{ server.level }}"
                      [style.height.%]="server.percent"
                    ></span>
                    <span class="fa-server__number">{{
                      server.percent === null ? '–' : server.percent + '%'
                    }}</span>
                  </span>
                  <span class="fa-server__name">{{ server.name }}</span>
                </a>
              }
            </div>
          </section>
        }
      }
    </div>
  `,
})
export class MonitorScreen {
  protected readonly now = inject(NowStore);
  private readonly nav = inject(ConsoleNav);
  private readonly clusterList = inject(ClusterService);
  protected readonly link = problemsLink;

  protected readonly clusters = computed(() =>
    monitorItems(this.nav.sections()).some((i) => i.id === 'clusters')
      ? clustersNow(this.clusterList.clusters(), !!this.clusterList.listErrorMessage())
      : null,
  );

  protected readonly logs = computed(() =>
    this.nav.sections().some((s) => s.items.some((i) => i.id === 'logs' && !i.locked)),
  );

  protected readonly unwell = computed(() =>
    this.now.unwell().map((app) => {
      const { slowness } = app;
      const times = slowness && timesUsual(slowness.seconds, slowness.usual);
      return {
        ...app,
        speed: slowness && sayDuration(slowness.seconds),
        times: times ? `${times} times slower than usual` : 'Slower than usual',
      };
    }),
  );

  protected readonly wellSays = computed(() => {
    const count = this.now.well().length;
    if (!count) return 'All apps';
    return count === 1 ? '1 app running well' : `${count} apps running well`;
  });

  protected readonly servers = computed(() =>
    this.now.servers().map((node) => {
      const percent = node.memoryPercent === null ? null : Math.round(node.memoryPercent);
      return {
        name: shortName(node.node, node.clusterName),
        link: serverLink(node),
        percent,
        level: memoryLevel(node.memoryPercent),
        aria:
          percent === null
            ? `${node.node}, not measured`
            : `${node.node}, memory ${percent} percent`,
      };
    }),
  );

  constructor() {
    this.now.follow();
  }
}

/** A server is often called after its cluster: on a small screen the end is what tells them apart. */
export function shortName(node: string, cluster: string): string {
  const rest = node.startsWith(`${cluster}-`) ? node.slice(cluster.length + 1) : node;
  return rest || node;
}
