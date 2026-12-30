import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApplicationTrafficService as TrafficApi } from '../../core/api/api/applicationTraffic.service';
import { SandboxService } from '../../core/services/sandbox.service';
import { storedSignal } from '../../core/state/stored-signal';
import { poll } from '../../core/state/poll';
import { AppGroupView, getGroupKind } from '../../features/model/application.models';
import { ApplicationService } from '../../features/service/application.service';
import { ClusterService } from '../../features/service/cluster.service';
import { FleetService } from '../../features/service/fleet.service';
import { OpenProblems } from '../../features/service/problem-page';
import { InstallationNowService } from '../../features/service/installation-now.service';
import { ProjectsService } from '../../features/service/projects.service';
import {
  AppNow,
  Known,
  Slowness,
  appNow,
  gravePlaces,
  headlineOf,
  troublesOf,
  warns,
} from './condition';
import { Point, isSlow, lastValue, lately, usualOf, worthALook } from './usual';

const DAY_MS = 24 * 60 * 60_000;
const LOOK_AGAIN_MS = 60_000;
/** How long the first sentence waits for the servers before it speaks of the apps only. */
const PATIENCE_MS = 2_500;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** A day of measures is read only for the few that answer slowly at all. */
const CHECKED = 4;

/** How everything is right now, read the same way by every screen that says it. */
@Injectable({ providedIn: 'root' })
export class NowStore {
  private readonly applications = inject(ApplicationService);
  private readonly clusters = inject(ClusterService);
  private readonly fleet = inject(FleetService);
  private readonly installation = inject(InstallationNowService);
  private readonly traffic = inject(TrafficApi);
  private readonly sandbox = inject(SandboxService);
  private readonly projectList = inject(ProjectsService);

  private readonly problems = inject(OpenProblems);

  private readonly slow = signal<ReadonlyMap<string, Slowness>>(new Map());
  private readonly read = signal(false);
  private readonly failed = signal(false);
  private readonly charts = signal<ReadonlyMap<string, readonly Point[]>>(new Map());

  readonly project = storedSignal<string | null>('phone-project', null);
  readonly projects = this.projectList.projects;
  /** The project that was picked, unless it is gone. */
  readonly picked = computed(() => this.projects().find((p) => p.id === this.project()) ?? null);
  readonly projectName = computed(() => this.picked()?.name ?? 'All projects');

  private readonly late = computed(() => this.failed() || this.applications.unanswered() > 0);
  readonly unread = computed(() => this.late() && !this.apps().length);
  private readonly waited = signal(false);
  /** The servers and what needs the person were asked for and either came or did not. */
  private readonly rest = computed<'here' | 'refused' | 'missing' | 'coming'>(() => {
    if (this.sandbox.guest()) return 'refused';
    const needs = this.fleet.needsYouState();
    const { now, error, refused } = this.installation;
    if (error() || needs === 'error') return 'missing';
    if (refused() || needs === 'forbidden') return 'refused';
    return now() && needs === 'ready' ? 'here' : 'coming';
  });
  readonly known = computed<Known>(() => {
    if (this.late() || this.rest() === 'missing') return 'partly';
    return this.rest() === 'here' ? 'all' : 'apps';
  });
  readonly ready = this.read.asReadonly();
  /** Enough came to say how things are without taking it back a moment later. */
  readonly sure = computed(
    () => this.read() && (this.rest() !== 'coming' || this.waited() || this.troubles().length > 0),
  );

  private readonly everyApp = computed(() => this.nowOf(this.applications.applicationGroups()));
  /** Of the project that was picked, when one was. */
  readonly apps = computed(() => this.ofPicked(this.everyApp()));
  /** The same as a list shows them: a stack is one of them. */
  readonly listed = computed(() => this.ofPicked(this.nowOf(this.applications.listedGroups())));
  /** Nothing in any project, and every cluster said so. */
  readonly nothingYet = computed(
    () => this.read() && !this.late() && !this.applications.refused() && !this.everyApp().length,
  );

  private nowOf(groups: readonly AppGroupView[]): AppNow[] {
    return groups
      .filter((g) => g.category !== 'system' && getGroupKind(g) !== 'SYSTEM')
      .map((g) => appNow(g, this.slow(), this.problems.all()));
  }

  private ofPicked(apps: AppNow[]): AppNow[] {
    const project = this.picked()?.id;
    return apps.filter((app) => !project || app.projectId === project);
  }
  readonly servers = computed(() => this.installation.now()?.nodes ?? []);
  readonly troubles = computed(() =>
    troublesOf(
      this.apps(),
      this.servers(),
      this.fleet.needsYou()?.items ?? [],
      this.problems.all(),
    ),
  );
  readonly headline = computed(() =>
    headlineOf(
      this.troubles(),
      this.apps().filter((a) => a.condition === 'well').length,
      this.known(),
    ),
  );
  /** What is wrong with servers and clusters, when it cannot wait. */
  readonly elsewhere = computed(() => gravePlaces(this.problems.all()));
  readonly well = computed(() => this.apps().filter((a) => a.condition === 'well'));
  readonly unwell = computed(() =>
    this.troubles().flatMap(({ app, link }) =>
      app
        ? [
            {
              ...app,
              link,
              points: this.charts().get(app.id) ?? [],
              warns: warns(app),
            },
          ]
        : [],
    ),
  );

  /** Kept up to date for as long as the screen that asked is open. */
  follow(screen = inject(DestroyRef)): void {
    void this.load();
    if (!this.waited()) {
      const patience = setTimeout(() => this.waited.set(true), PATIENCE_MS);
      screen.onDestroy(() => clearTimeout(patience));
    }
    if (!this.projects().length) this.projectList.loadProjects();
    poll(() => void this.load(), LOOK_AGAIN_MS, { destroyRef: screen });
  }

  async load(): Promise<void> {
    const problems = this.sandbox.guest() ? null : this.problems.load();
    try {
      await this.applications.loadApplications();
      if (problems) await Promise.race([problems, sleep(PATIENCE_MS)]);
      this.failed.set(false);
      this.read.set(true);
    } catch {
      this.failed.set(true);
      return;
    }
    if (this.sandbox.guest()) return;
    await Promise.allSettled([
      this.clusters.loadClusters(),
      this.installation.load(),
      this.fleet.loadNeedsYou(),
      this.look(),
    ]);
  }

  private async look(): Promise<void> {
    const found = await Promise.allSettled(
      this.clusters
        .clusters()
        .flatMap(({ id }) =>
          id
            ? [firstValueFrom(this.traffic.applicationTrafficControllerGetClusterTraffic(id))]
            : [],
        ),
    );
    const suspects = found
      .flatMap((r) => (r.status === 'fulfilled' ? r.value.applications : []))
      .filter((a) => worthALook(a.p95_seconds))
      .sort((a, b) => (b.p95_seconds ?? 0) - (a.p95_seconds ?? 0))
      .slice(0, CHECKED);
    const slow = new Map<string, Slowness>();
    const charts = new Map<string, readonly Point[]>();
    await Promise.allSettled(
      suspects.map(async ({ app_id }) => {
        const points = await this.speedOf(app_id);
        const usual = usualOf(points);
        const seconds = lastValue(points);
        if (!usual || seconds === null || !isSlow(seconds, usual)) return;
        slow.set(app_id, { seconds, usual });
        charts.set(app_id, lately(points));
      }),
    );
    this.slow.set(slow);
    this.charts.set(charts);
  }

  private async speedOf(id: string): Promise<Point[]> {
    const end = Date.now();
    const history = await firstValueFrom(
      this.traffic.applicationTrafficControllerGetAppTrafficHistory(
        id,
        new Date(end - DAY_MS).toISOString(),
        new Date(end).toISOString(),
        undefined,
        '5m',
      ),
    );
    return history.data_points.map((p) => ({ at: Date.parse(p.timestamp), value: p.p95_seconds }));
  }
}
