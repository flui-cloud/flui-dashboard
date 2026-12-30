import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { provideIcons } from '@ng-icons/core';
import { lucideRefreshCw } from '@ng-icons/lucide';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { IntroHelp } from '../../introductions/intro-help';
import { IntroStage } from '../../introductions/intro-stage';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { ProvidersService } from '../../service/providers.service';
import { ProjectsService } from '../../service/projects.service';
import { FleetService } from '../../service/fleet.service';
import { ApplicationMetricsService } from '../../../core/api/api/applicationMetrics.service';
import type { AppMetricsDto } from '../../../core/api/model/appMetricsDto';
import { AppGroupView } from '../../model/application.models';
import {
  WorkloadEntry,
  WorkloadList,
  isWorkloadList,
  workloadEntries,
  workloadTypeOf,
  workloadTypeOptions,
} from '../../model/workload-list';
import { ClusterStatus } from '../../model/cluster.models';
import { whenBack } from '../../../core/state/when-back';
import { CurrentSurfaceService } from '../../../core/services/current-surface.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { InstallPromptService } from '../../../core/services/install-prompt.service';
import { accessOf } from '../../model/app-access';
import {
  ApplicationsListSurfaceInput,
  ApplicationsListSurfaceRevision,
  buildApplicationsListSurface,
  presentedContent,
} from './applications-list-surface';
import {
  ListFilters,
  ListRow,
  buildListRow,
  matchesView,
  primaryOf,
  sortRows,
  viewCounts,
} from './applications-list-rows';
import {
  EMPTY_FILTERS,
  activeFilterCount,
  listCopy,
  listSummary,
  providerName,
} from './applications-list-kind';
import {
  ApplicationsListShowcaseComponent,
  showcaseNote,
} from './applications-list-showcase.component';
import { ApplicationsListSupersededComponent } from './applications-list-superseded.component';
import { ApplicationsListTableComponent } from './applications-list-table.component';
import { ApplicationsListToolbarComponent } from './applications-list-toolbar.component';
import { CopiedStacks } from '../../stacks/data/copied-stacks.service';
import { stackLink, stackQuery } from '../../stacks/data/stack-links';
import { AddScope, AddWorkloadMenuComponent } from './add-workload-menu.component';

@Component({
  selector: 'app-applications-list',
  imports: [
    ApplicationsListToolbarComponent,
    ApplicationsListTableComponent,
    ApplicationsListShowcaseComponent,
    ApplicationsListSupersededComponent,
    AddWorkloadMenuComponent,
    FlPageHeader,
    FlPanel,
    FlAlert,
    FlButton,
    FlIcon,
    IntroHelp,
    IntroStage,
    FlLoadingState,
    FlEmptyState,
  ],
  providers: [provideIcons({ lucideRefreshCw })],
  template: `
    <ng-template #first>
      <app-add-workload-menu [scope]="addScope()" [label]="firstLabel()" />
    </ng-template>
    <ng-template #again>
      <button
        type="button"
        class="in-ghost"
        [disabled]="isLoading()"
        (click)="refreshApplications()"
        data-testid="look-again"
      >
        <fl-icon name="lucideRefreshCw" [size]="14" />Refresh
      </button>
    </ng-template>

    @if (introduces(); as section) {
      <app-intro-stage [section]="section" [action]="first" [tools]="again" />
    } @else {
      <div class="fl-page">
        <fl-page-header [title]="pageTitle() + ' (' + listOwnGroups().length + ')'">
          @if (addScope(); as section) {
            <app-intro-help headerStatus [section]="section" [action]="first" />
          }
          <span headerMeta data-testid="apps-summary">{{ summary() }}</span>
          @if (isBackgroundRefreshing()) {
            <span headerMeta class="text-fl-ink-muted">Syncing…</span>
          }
          <ng-container headerActions>
            <button
              flButton
              type="button"
              [iconOnly]="true"
              aria-label="Refresh"
              [disabled]="isLoading()"
              (click)="refreshApplications()"
            >
              <fl-icon name="lucideRefreshCw" />
            </button>
            @if (addScope(); as scope) {
              <app-add-workload-menu [scope]="scope" />
            }
          </ng-container>
        </fl-page-header>

        @if (errorMessage() && !isLoading()) {
          <fl-alert tone="error" title="Could not load the list">{{ errorMessage() }}</fl-alert>
        }

        @if (list() === 'applications') {
          <app-applications-list-superseded />
        }

        <fl-panel [flush]="true">
          <app-applications-list-toolbar
            panelToolbar
            [filters]="filtersState()"
            [counts]="counts()"
            [typeOptions]="typeOptions()"
            [backupKnown]="coverageById() !== null"
            [clusterOptions]="clusterOptions()"
            [projectOptions]="projectOptions()"
            [resultCount]="ownRows().length"
            (filterChange)="updateFilter($event.field, $event.value)"
          />
          @if (isInitialLoading()) {
            <fl-loading-state [rows]="5" />
          } @else if (ownRows().length === 0) {
            <fl-empty-state
              [title]="emptyTitle()"
              [body]="activeFiltersCount() > 0 ? 'Nothing matches these filters.' : emptySubtitle()"
            >
              @if (activeFiltersCount() > 0) {
                <button flButton size="sm" type="button" (click)="clearFilters()">
                  Clear filters
                </button>
              } @else if (addScope(); as scope) {
                <app-add-workload-menu [scope]="scope" />
              }
            </fl-empty-state>
          } @else {
            <app-applications-list-table
              [rows]="ownRows()"
              [nameHeader]="list() === 'data' ? 'Data store' : 'Application'"
              [search]="filtersState().search"
              (open)="openRecap($event)"
            />
          }
        </fl-panel>

        @if (showcaseRows().length > 0) {
          <app-applications-list-showcase
            [rows]="showcaseRows()"
            [readOnly]="showcaseReadOnly()"
            [why]="showcaseWhy()"
            (open)="openRecap($event)"
          />
        }
      </div>
    }
  `,
})
export class ApplicationsListComponent implements OnInit, OnDestroy {
  private readonly appService = inject(ApplicationService);
  private readonly clusterService = inject(ClusterService);
  private readonly providers = inject(ProvidersService);
  private readonly projects = inject(ProjectsService);
  private readonly fleet = inject(FleetService);
  private readonly metricsApi = inject(ApplicationMetricsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly currentSurface = inject(CurrentSurfaceService);
  private readonly sandbox = inject(SandboxService);
  private readonly installPrompt = inject(InstallPromptService);
  private readonly copied = inject(CopiedStacks);

  readonly list = signal<WorkloadList>(
    isWorkloadList(this.route.snapshot.data['list'])
      ? this.route.snapshot.data['list']
      : 'applications',
  );
  filtersState = signal<ListFilters>({
    ...EMPTY_FILTERS,
    type: this.route.snapshot.queryParamMap?.get('type') ?? '',
  });

  allApplications = this.appService.applications;
  isLoading = this.appService.loading;
  isBackgroundRefreshing = this.appService.backgroundRefreshing;
  errorMessage = this.appService.errorMessage;

  private readonly usage = signal<ReadonlyMap<string, AppMetricsDto>>(new Map());

  private readonly copy = computed(() => listCopy(this.list()));
  pageTitle = computed(() => this.copy().title);
  readonly addScope = computed<AddScope>(() => {
    const list = this.list();
    return list === 'system' ? null : list;
  });
  protected readonly firstLabel = computed(() =>
    this.list() === 'data' ? 'Add a data store' : 'Deploy an application',
  );
  /** Until it was read, and after a read that failed, a full list looks like an empty one. */
  private readonly looked = signal(false);
  protected readonly introduces = computed<AddScope>(() =>
    !this.looked() ||
    this.unanswered() ||
    this.refused() ||
    this.errorMessage() ||
    this.listGroups().length ||
    this.activeFiltersCount()
      ? null
      : this.addScope(),
  );
  private readonly unanswered = this.appService.unanswered;
  private readonly refused = this.appService.refused;
  emptyTitle = computed(() =>
    this.unanswered()
      ? 'Not every cluster answered'
      : this.refused()
        ? 'Nothing you can see here'
        : this.copy().emptyTitle,
  );
  emptySubtitle = computed(() =>
    this.unanswered()
      ? 'What runs there cannot be shown now.'
      : this.refused()
        ? 'Your access does not cover every cluster.'
        : this.copy().emptySubtitle,
  );

  allGroups = this.appService.listedGroups;

  private readonly entries = computed(() => workloadEntries(this.allGroups(), this.list()));

  private readonly partOfById = computed(
    () =>
      new Map(
        this.entries()
          .filter((e) => e.partOf)
          .map((e) => [e.group.id, e.partOf!]),
      ),
  );

  listGroups = computed(() => this.entries().map((e: WorkloadEntry) => e.group));

  /** The counts are the caller's own: the showcase belongs to whoever runs this instance. */
  listOwnGroups = computed(() => this.listGroups().filter((g) => !this.isShowcase(g)));

  readonly typeOptions = computed(() => workloadTypeOptions(this.listGroups(), this.list()));

  protected readonly coverageById = computed(() => {
    const coverage = this.fleet.coverage();
    if (this.fleet.coverageState() !== 'ready' || !coverage) return null;
    return new Map(coverage.applications.map((r) => [r.applicationId, r]));
  });

  /** Asked only of the projects that have a saved stack, and again when one more is there. */
  private readonly stacksOf = computed(() =>
    this.allGroups()
      .flatMap((g) => (g.stackId && g.projectId ? [`${g.projectId}/${g.stackId}`] : []))
      .sort((a, b) => a.localeCompare(b))
      .join(),
  );
  private readonly realData = resource({
    params: () => this.stacksOf() || undefined,
    loader: ({ params }) =>
      this.copied.marksIn([...new Set(params.split(',').map((s) => s.split('/')[0]))]),
  });

  private readonly rowsById = computed(() => {
    const clusters = new Map(this.clusterService.clusters().map((c) => [c.id, c]));
    const projects = new Map(this.projects.projects().map((p) => [p.id, p]));
    const usage = this.usage();
    const coverage = this.coverageById();
    const now = Date.now();
    const rows = new Map<string, ListRow>();
    const partOf = this.partOfById();
    const realData = this.realData.hasValue() ? this.realData.value() : undefined;
    for (const g of this.listGroups()) {
      const cluster = clusters.get(g.clusterId);
      const projectId = this.projectIdOf(g);
      rows.set(
        g.id,
        buildListRow(g, {
          clusterName: cluster?.name ?? '',
          providerName: providerName(
            cluster?.provider,
            (id) => this.providers.getProviderById(id)?.displayName,
          ),
          project: (projectId && projects.get(projectId)) || null,
          usage,
          coverage,
          partOf: partOf.get(g.id) ?? null,
          realData,
          now,
        }),
      );
    }
    return rows;
  });

  private rowsOf(groups: AppGroupView[]): ListRow[] {
    const byId = this.rowsById();
    return groups.map((g) => byId.get(g.id)).filter((r): r is ListRow => !!r);
  }

  private readonly ownAllRows = computed(() => this.rowsOf(this.listOwnGroups()));

  readonly counts = computed(() => viewCounts(this.ownAllRows()));

  listRunningCount = computed(() => this.counts().running);
  listFailedCount = computed(
    () => this.listOwnGroups().filter((g) => g.status === 'failed').length,
  );

  summary = computed(() => listSummary(this.listOwnGroups(), this.list()));

  clusterOptions = computed(() => {
    const used = new Set(this.listGroups().map((g) => g.clusterId));
    return this.clusterService
      .clusters()
      .filter((c) => !!c.id && used.has(c.id))
      .map((c) => ({ id: c.id!, name: c.name ?? c.id! }));
  });

  projectOptions = computed(() => {
    const used = new Set(
      this.listGroups()
        .map((g) => this.projectIdOf(g))
        .filter((id): id is string => !!id),
    );
    return this.projects.projects().filter((p) => used.has(p.id));
  });

  isInitialLoading = computed(() => this.isLoading() && this.allApplications().length === 0);

  filteredGroups = computed(() => {
    const f = this.filtersState();
    const search = f.search.trim().toLowerCase();
    const byId = this.rowsById();
    return this.listGroups().filter((g) => {
      const row = byId.get(g.id);
      if (!row) return false;
      if (search && !row.searchText.includes(search)) return false;
      if (!matchesView(row, f.view)) return false;
      if (f.type && workloadTypeOf(g)?.key !== f.type) return false;
      if (f.cluster && g.clusterId !== f.cluster) return false;
      if (f.project && this.projectIdOf(g) !== f.project) return false;
      return true;
    });
  });

  private projectIdOf(g: AppGroupView): string | null | undefined {
    return g.projectId ?? primaryOf(g)?.projectId;
  }

  /**
   * The showcase is drawn apart from the rest, under its own heading, read off
   * `access.showcase`, which the API decides.
   */
  private isShowcase(g: AppGroupView): boolean {
    return !!accessOf(primaryOf(g))?.showcase;
  }

  ownGroups = computed(() => this.filteredGroups().filter((g) => !this.isShowcase(g)));
  showcaseGroups = computed(() => this.filteredGroups().filter((g) => this.isShowcase(g)));

  ownRows = computed(() => sortRows(this.rowsOf(this.ownGroups())));
  showcaseRows = computed(() => sortRows(this.rowsOf(this.showcaseGroups())));

  /** "read-only" is a fact about the caller: the operator running these applications may change them. */
  showcaseReadOnly = computed(() =>
    this.showcaseGroups().every((g) => !!accessOf(primaryOf(g))?.readOnly),
  );

  showcaseWhy = computed(() =>
    showcaseNote(this.sandbox.whyFor('showcase'), this.installPrompt.readOnly()),
  );

  activeFiltersCount = computed(() => activeFilterCount(this.filtersState()));

  private readonly surfaceRevision = new ApplicationsListSurfaceRevision();

  readonly surface = computed(() => {
    const input: ApplicationsListSurfaceInput = {
      list: this.list(),
      filteredGroups: this.filteredGroups(),
      totalForKind: this.listGroups().length,
      runningCount: this.listRunningCount(),
      failedCount: this.listFailedCount(),
      attentionCount: this.counts().attention,
      noBackupCount: this.coverageById() === null ? null : this.counts().no_backup,
      filters: this.filtersState(),
      activeFiltersCount: this.activeFiltersCount(),
      isInitialLoading: this.isInitialLoading(),
      hasLoadError: !!this.errorMessage() && !this.isLoading(),
    };
    return buildApplicationsListSurface(input, {
      revision: this.surfaceRevision.next(presentedContent(input)),
      generatedAt: new Date().toISOString(),
    });
  });

  constructor() {
    whenBack(() => this.refreshApplications());
    effect(() => {
      this.currentSurface.set(this.surface());
    });
  }

  ngOnInit(): void {
    if (this.clusterService.clusters().length === 0) {
      this.clusterService.loadClusters().catch(() => undefined);
    }
    if (this.projects.projects().length === 0) this.projects.loadProjects();
    void this.refreshApplications();
  }

  ngOnDestroy(): void {
    this.currentSurface.set(null);
  }

  private readonly superseded = viewChild(ApplicationsListSupersededComponent);

  async refreshApplications() {
    void this.superseded()?.refresh();
    try {
      await this.appService.loadApplications();
    } catch (error) {
      console.error('Failed to refresh applications:', error);
    }
    this.looked.set(!this.errorMessage());
    void this.fleet.loadCoverage();
    void this.loadUsage();
  }

  /** Readings per cluster, as the cluster Monitoring page reads them; a cluster that does not answer leaves its rows at a dash. */
  private async loadUsage(): Promise<void> {
    const status = new Map(this.clusterService.clusters().map((c) => [c.id, c.status]));
    const ids = [...new Set(this.listGroups().map((g) => g.clusterId))].filter((id) => {
      const s = status.get(id);
      return !s || s === ClusterStatus.ACTIVE;
    });
    const results = await Promise.allSettled(
      ids.map((id) =>
        firstValueFrom(this.metricsApi.applicationMetricsControllerGetClusterAppsMetrics(id)),
      ),
    );
    const next = new Map<string, AppMetricsDto>();
    for (const r of results) {
      if (r.status !== 'fulfilled') continue;
      for (const app of r.value.applications ?? []) next.set(app.app_id, app);
    }
    this.usage.set(next);
  }

  updateFilter<K extends keyof ListFilters>(field: K, value: ListFilters[K]) {
    this.filtersState.update((current) => ({ ...current, [field]: value }));
  }

  clearFilters() {
    this.filtersState.set(EMPTY_FILTERS);
  }

  openRecap(id: string) {
    const stack = this.allGroups().find((g) => g.stackId === id);
    if (stack) {
      this.router.navigate(stackLink(id), {
        queryParams: stackQuery(this.projectIdOf(stack)),
      });
      return;
    }
    if (this.partOfById().has(id)) {
      this.router.navigate(['/apps/applications', id]);
      return;
    }
    this.router.navigate(['/apps/recap', id], {
      queryParams: { from: this.list() },
    });
  }
}
