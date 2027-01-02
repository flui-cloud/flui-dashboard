import { ApplicationGroupDto } from '../../core/api/model/applicationGroupDto';
import { Injectable, signal, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import {
  Application,
  ApplicationStatus,
  ApplicationStatusEnum,
  ApplicationCategoryEnum,
  ApplicationKind,
  ApplicationKindEnum,
  ApplicationGroupTypeEnum,
  AppGroupView,
  DeployWizardConfiguration,
  DeploymentProgress,
  standaloneGroupOf,
} from '../model/application.models';
import { ApplicationsService } from '../../core/api/api/applications.service';
import { ClusterService } from './cluster.service';
import {
  AppRuntimeWebSocketService,
  OperationProgressEvent,
} from './app-runtime-websocket.service';
import { NotificationService } from '../../core/services/notification.service';
import { RemovalOutcome, outcomeOf, outcomeText } from '../model/removal-preview';
import {
  StackRecord,
  holdsInstalls,
  installsApart,
  stackRecordsOf,
  withStacks,
} from '../model/stack-groups';
import { workloadListCounts } from '../model/workload-list';
import { AppConfigService } from '../../core/services/app-config.service';

export interface RemovalPreviewVolume {
  name: string;
  namespace: string;
  applicationId: string;
  applicationName: string;
  requested: string | null;
  requestedBytes: number;
  sizeLabel: string;
  storageClass: string | null;
  phase: string | null;
  attributedBy: string;
}

/** A database or service the application created for itself, which is removed with it. */
export interface RemovedServiceOffer {
  serviceName: string;
  block: string;
  installId?: string | null;
  applicationId: string;
}

export interface RemovalPreview {
  removes: 'catalog-install' | 'application';
  label: string;
  applications: { id: string; name: string; slug: string }[];
  volumes: RemovalPreviewVolume[];
  totalBytes: number;
  totalLabel: string;
  volumesKnown: boolean;
  dataWarning: string | null;
  note?: string;
  snapshotOffer?: RemovedServiceOffer[];
  /** Services left running, and why. Missing altogether from an API that does not say. */
  keptNote?: string | null;
  backupNote?: string | null;
  previewNote?: string | null;
}

export interface GenerateWorkflowParams {
  branch: string;
  framework: string;
  packageManager?: 'npm' | 'yarn' | 'pnpm';
  nodeVersion?: string;
  javaVersion?: string;
  dotnetVersion?: string;
  port?: number;
  buildTool?: 'maven' | 'gradle';
  appName?: string;
}

export interface GenerateWorkflowResult {
  committed: boolean;
  workflowUrl: string;
  runId?: string;
  pullRequestUrl?: string;
  buildStarted?: boolean;
}

export type WorkflowDelivery = 'push' | 'pull-request';

export interface WorkflowWrite {
  target: string;
  what: string;
}

export interface WorkflowConsent {
  repository: string;
  branch: string;
  delivery: WorkflowDelivery;
  deliveryNote: string;
  writes: WorkflowWrite[];
  workflowYaml: string;
  webhookSecretName: string | null;
  webhookSecretNote: string | null;
  usesYourActionsMinutes: boolean;
  builtOnFluiMachines: boolean;
}

export interface BuildExpectation {
  samples: number;
  medianSeconds: number | null;
  slowestSeconds: number | null;
  source: 'this-application' | 'your-recent-builds' | 'none';
  note: string;
}

export interface WorkflowStatusResult {
  runId: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: 'success' | 'failure' | 'cancelled' | null;
  url: string;
  /** Full 40-char commit SHA for the workflow run (added by backend). */
  headSha?: string;
}

interface BundleMeta {
  name: string;
  slug: string;
  url?: string;
  primaryComponentId?: string;
  catalogSlug?: string;
  setupUnfinished?: boolean;
  category: Application['category'];
  createdAt: string;
}

const STATUS_SEVERITY: ApplicationStatus[] = [
  ApplicationStatusEnum.Failed,
  ApplicationStatusEnum.Degraded,
  ApplicationStatusEnum.Deleting,
  ApplicationStatusEnum.RollingBack,
  ApplicationStatusEnum.Updating,
  ApplicationStatusEnum.WaitingForRoom,
  ApplicationStatusEnum.Provisioning,
  ApplicationStatusEnum.AwaitingBuild,
  ApplicationStatusEnum.Pending,
  ApplicationStatusEnum.Stopped,
  ApplicationStatusEnum.Running,
];

export function aggregateStatus(statuses: ApplicationStatus[]): ApplicationStatus {
  for (const candidate of STATUS_SEVERITY) {
    if (statuses.includes(candidate)) return candidate;
  }
  return ApplicationStatusEnum.Running;
}

/** Not allowed, or no longer there: asking again changes nothing. */
function isRefusal(error: unknown): boolean {
  return [403, 404].includes(statusOf(error));
}

function statusOf(error: unknown): number {
  return (error as { status?: number } | null)?.status ?? 0;
}

function bundleMetaOf(group: ApplicationGroupDto): { installId: string; meta: BundleMeta } | null {
  if (group.type !== 'composed' || !group.catalogInstallId) return null;
  return {
    installId: group.catalogInstallId,
    meta: {
      name: group.name,
      slug: group.slug,
      url: group.url,
      primaryComponentId: group.primaryComponentId,
      catalogSlug: group.catalogSlug,
      setupUnfinished: group.setupUnfinished,
      category: group.category,
      createdAt: group.createdAt,
    },
  };
}

/** A showcase component arrives without its cluster; the list it came from knows it. */
function withClusterOf(components: Application[], clusterId: string): Application[] {
  return components.map((c) => (c.clusterId ? c : { ...c, clusterId }));
}

@Injectable({
  providedIn: 'root',
})
export class ApplicationService {
  private readonly applicationsApi = inject(ApplicationsService);
  private readonly clusterService = inject(ClusterService);
  private readonly wsService = inject(AppRuntimeWebSocketService);
  private readonly notificationService = inject(NotificationService);
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  // State signals
  private readonly applicationsList = signal<Application[]>([]);
  /** Clusters whose applications could not be read: what is listed for them is what was known. */
  private readonly _unanswered = signal(0);
  readonly unanswered = this._unanswered.asReadonly();
  private readonly _refused = signal(false);
  /** Some cluster would not say what runs there: what is listed may not be everything. */
  readonly refused = this._refused.asReadonly();
  private readonly bundleMeta = signal<Record<string, BundleMeta>>({});
  private readonly stackRecords = signal<StackRecord[]>([]);
  private readonly selectedApplicationSignal = signal<Application | null>(null);
  private readonly isLoading = signal<boolean>(false);
  private readonly error = signal<string | null>(null);

  // Deploy wizard tracking (kept for wizard/progress compatibility)
  private readonly currentDeploymentProgress = signal<DeploymentProgress | null>(null);
  private deploymentPollingInterval: ReturnType<typeof setInterval> | null = null;

  // Delete operation tracking
  private readonly _deleteProgress = signal<OperationProgressEvent | null>(null);
  private readonly _deletingAppIds = new Set<string>();
  private readonly _deletedAppIds = new Set<string>();

  // Background revalidation (SWR pattern)
  private readonly isBackgroundRefreshing = signal<boolean>(false);

  // Public readonly signals
  readonly applications = this.applicationsList.asReadonly();
  readonly loading = this.isLoading.asReadonly();
  readonly backgroundRefreshing = this.isBackgroundRefreshing.asReadonly();
  readonly errorMessage = this.error.asReadonly();
  readonly deployment = this.currentDeploymentProgress.asReadonly();
  readonly deleteProgress = this._deleteProgress.asReadonly();

  // Computed signals
  readonly hasApplications = computed(() => this.applicationsList().length > 0);

  readonly applicationGroups = computed<AppGroupView[]>(() => {
    const meta = this.bundleMeta();
    const byInstall = new Map<string, Application[]>();
    const standalone: Application[] = [];
    for (const app of this.applicationsList()) {
      const installId = app.catalogInstallId;
      if (installId && meta[installId]) {
        const bucket = byInstall.get(installId) ?? [];
        bucket.push(app);
        byInstall.set(installId, bucket);
      } else {
        standalone.push(app);
      }
    }

    const groups: Array<AppGroupView & { _sort: number }> = [];
    for (const [installId, components] of byInstall) {
      const m = meta[installId];
      const primary = components.find((c) => c.id === m.primaryComponentId) ?? components[0];
      groups.push({
        id: installId,
        type: ApplicationGroupTypeEnum.Composed,
        name: m.name,
        status: aggregateStatus(components.map((c) => c.status)),
        category: m.category,
        clusterId: components[0].clusterId,
        url: m.url,
        catalogSlug: m.catalogSlug,
        catalogInstallId: installId,
        setupUnfinished: m.setupUnfinished,
        primaryComponentId: m.primaryComponentId,
        projectId: primary?.projectId ?? null,
        createdAt: m.createdAt,
        components,
        _sort: new Date(m.createdAt).getTime(),
      });
    }
    for (const app of standalone) {
      groups.push({ ...standaloneGroupOf(app), _sort: new Date(app.createdAt).getTime() });
    }

    groups.sort((a, b) => b._sort - a._sort);
    return groups.map(({ _sort, ...g }) => g);
  });

  /**
   * The same groups with each saved stack shown as one. Pages that act on an
   * application or an install keep reading `applicationGroups`: a stack is
   * never what gets deleted or managed there.
   */
  readonly listedGroups = computed(() =>
    withStacks(this.applicationGroups(), this.stackRecords(), aggregateStatus),
  );

  /**
   * An application in the showcase arrives without its cluster (the API keeps
   * placement to itself); the list it was asked from knows which cluster that was.
   */
  readonly selectedApplication = computed(() => {
    const app = this.selectedApplicationSignal();
    if (!app || app.clusterId) return app;
    const listed = this.applicationsList().find((a) => a.id === app.id);
    return listed?.clusterId ? { ...app, clusterId: listed.clusterId } : app;
  });

  refreshSelectedApplication(app: Application): void {
    this.selectedApplicationSignal.set(app);
  }

  clearSelectedApplication(): void {
    this.selectedApplicationSignal.set(null);
  }

  readonly runningAppsCount = computed(
    () => this.applicationGroups().filter((g) => g.status === ApplicationStatusEnum.Running).length,
  );

  readonly failedAppsCount = computed(
    () => this.applicationGroups().filter((g) => g.status === ApplicationStatusEnum.Failed).length,
  );

  readonly provisioningAppsCount = computed(
    () =>
      this.applicationGroups().filter((g) => g.status === ApplicationStatusEnum.Provisioning)
        .length,
  );

  readonly systemAppsCount = computed(
    () =>
      this.applicationGroups().filter((g) => g.category === ApplicationCategoryEnum.System).length,
  );

  readonly userAppsCount = computed(
    () =>
      this.applicationGroups().filter((g) => g.category === ApplicationCategoryEnum.User).length,
  );

  readonly databasesCount = computed(
    () =>
      this.applicationGroups().filter((g) => this.groupKind(g) === ApplicationKindEnum.Database)
        .length,
  );

  readonly applicationsCount = computed(
    () =>
      this.applicationGroups().filter((g) => this.groupKind(g) === ApplicationKindEnum.Application)
        .length,
  );

  readonly toolsCount = computed(
    () =>
      this.applicationGroups().filter((g) => this.groupKind(g) === ApplicationKindEnum.Tool).length,
  );

  readonly systemKindCount = computed(
    () =>
      this.applicationGroups().filter((g) => this.groupKind(g) === ApplicationKindEnum.System)
        .length,
  );

  readonly workloadListCounts = computed(() => workloadListCounts(this.listedGroups()));

  readonly userTotalAppsCount = computed(
    () => this.databasesCount() + this.applicationsCount() + this.toolsCount(),
  );

  private groupKind(g: AppGroupView): ApplicationKind {
    const primary = g.components.find((c) => c.id === g.primaryComponentId) ?? g.components[0];
    return primary?.kind ?? ApplicationKindEnum.Application;
  }

  /**
   * Load all applications across all clusters.
   * Without explicit refresh=true, uses Stale-While-Revalidate:
   * shows DB data immediately, then refreshes from Kubernetes in background.
   */
  async loadApplications(refresh?: boolean): Promise<void> {
    if (refresh === true) {
      // Manual refresh: show loading spinner, single slow call to Kubernetes
      await this._doFetch(true, true);
    } else {
      // SWR: fast DB call first, then background revalidation from Kubernetes
      await this._doFetch(false, true);
      this.isBackgroundRefreshing.set(true);
      this._doFetch(true, false).finally(() => this.isBackgroundRefreshing.set(false));
    }
  }

  /**
   * Core fetch implementation.
   * @param refresh - whether to reconcile from Kubernetes (true=slow, false=DB only)
   * @param setLoadingState - whether to update isLoading signal and surface errors to UI
   */
  private async _doFetch(refresh: boolean, setLoadingState: boolean): Promise<void> {
    if (setLoadingState) {
      this.isLoading.set(true);
      this.error.set(null);
    }

    try {
      let clusters = this.clusterService.clusters();
      if (clusters.length === 0) {
        await this.clusterService.loadClusters();
        clusters = this.clusterService.clusters();
      }

      const validClusters = clusters.filter((c) => !!c.id);

      const results = await Promise.allSettled(
        validClusters.map((cluster) => this.fetchGroups(cluster.id!, refresh)),
      );

      const allApps: Application[] = [];
      const meta: Record<string, BundleMeta> = {};
      const stacks: StackRecord[] = [];
      let unanswered = 0;
      let refused = false;
      for (const [index, result] of results.entries()) {
        const askedCluster = validClusters[index].id!;
        if (result.status === 'rejected') {
          if (isRefusal(result.reason)) {
            if (statusOf(result.reason) === 403) refused = true;
            continue;
          }
          unanswered++;
          const known = this.applicationsList().filter((a) => a.clusterId === askedCluster);
          allApps.push(...known);
          for (const { catalogInstallId: id } of known) {
            if (id && this.bundleMeta()[id]) meta[id] = this.bundleMeta()[id];
          }
          stacks.push(...this.stackRecords().filter((s) => s.clusterId === askedCluster));
          continue;
        }
        stacks.push(...result.value.stacks);
        for (const group of result.value.groups) {
          allApps.push(...withClusterOf(group.components, askedCluster));
          const bundle = bundleMetaOf(group);
          if (bundle) meta[bundle.installId] = bundle.meta;
        }
      }
      this.bundleMeta.set(meta);
      this.stackRecords.set(stacks);
      this._refused.set(refused);
      if (refresh || unanswered) this._unanswered.set(unanswered);

      const filtered = allApps.filter(
        (a) => a.status !== 'deleted' && !this._deletedAppIds.has(a.id),
      );

      // Preserve local 'deleting' status for apps the server hasn't caught up on yet
      const merged = filtered.map((a) =>
        this._deletingAppIds.has(a.id) ? { ...a, status: ApplicationStatusEnum.Deleting } : a,
      );

      this.applicationsList.set(merged);
      merged.forEach((a) => {
        if (a.id && a.name) this.wsService.registerAppName(a.id, a.name);
      });
    } catch (error: any) {
      if (setLoadingState) {
        const errorMessage =
          error?.error?.message || error?.message || 'Failed to load applications';
        console.error('Failed to load applications:', error);
        this.error.set(errorMessage);
        throw error;
      } else {
        console.warn('Background revalidation failed:', error);
      }
    } finally {
      if (setLoadingState) this.isLoading.set(false);
    }
  }

  /** An API without stacks ignores what is asked about them and answers as it always did. */
  private async fetchGroups(
    clusterId: string,
    refresh: boolean,
  ): Promise<{ groups: ApplicationGroupDto[]; stacks: StackRecord[] }> {
    const answer = await firstValueFrom(
      this.applicationsApi.applicationsControllerListGroupedByCluster(clusterId, refresh, true),
    );
    const groups = Array.isArray(answer) ? answer : [];
    const stacks = stackRecordsOf(groups);
    if (!holdsInstalls(groups)) return { groups, stacks };
    const byInstall = await firstValueFrom(
      this.applicationsApi.applicationsControllerListGroupedByCluster(clusterId, false),
    ).catch(() => null);
    if (Array.isArray(byInstall)) return { groups: byInstall, stacks };
    const known = this.bundleMeta();
    return { groups: groups.flatMap((g) => installsApart(g, (id) => known[id])), stacks };
  }

  /**
   * Get a specific application by ID
   */
  async getApplication(id: string): Promise<Application | null> {
    this.isLoading.set(true);
    this.error.set(null);

    try {
      const app = await firstValueFrom(
        this.applicationsApi.applicationsControllerFindById(id, true),
      );

      this.selectedApplicationSignal.set(app);
      if (app?.id && app?.name) this.wsService.registerAppName(app.id, app.name);
      return app;
    } catch (error: any) {
      const errorMessage = error?.error?.message || error?.message || 'Failed to load application';
      console.error('Failed to load application:', error);
      this.error.set(errorMessage);
      throw error;
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Silent fetch of an application for polling use cases (e.g. deploy monitor).
   * Unlike getApplication(), does NOT toggle the global isLoading / error signals,
   * so poll ticks don't flicker global loading indicators. Keeps
   * selectedApplicationSignal in sync so other views observe fresh data.
   * Throws on network errors so the caller can count consecutive failures.
   */
  async refreshApplication(id: string): Promise<Application | null> {
    const app = await firstValueFrom(this.applicationsApi.applicationsControllerFindById(id, true));
    if (app) {
      this.selectedApplicationSignal.set(app);
      if (app.id && app.name) this.wsService.registerAppName(app.id, app.name);
    }
    return app;
  }

  /**
   * Delete an application — initiates async deletion, tracks via WebSocket
   * with polling as fallback. WS is subscribed BEFORE the API call to avoid
   * race conditions where the operation completes before subscription is live.
   *
   * `services` holds the removal to the databases a person was shown.
   */
  async deleteApplication(id: string, services?: string): Promise<RemovalOutcome> {
    this.error.set(null);
    const statusBefore = this.applicationsList().find((a) => a.id === id)?.status;

    try {
      const appName =
        this.applicationsList().find((a) => a.id === id)?.name ??
        this.selectedApplicationSignal()?.name ??
        'Application';

      // cancelled flag shared between WS and polling — first to fire wins
      const cancelled = { value: false };

      // Mark as deleting immediately so UI shows it right away
      this._deletingAppIds.add(id);
      this._updateAppStatus(id, ApplicationStatusEnum.Deleting);

      // Subscribe BEFORE the API call to eliminate the race condition
      this.wsService.subscribeToOperationEvents(id, {
        onProgress: (e) => {
          this._deleteProgress.set(e);
        },
        onCompleted: () => {
          if (cancelled.value) return;
          cancelled.value = true;
          this._onDeleteCompleted(id);
        },
        onFailed: () => {
          if (cancelled.value) return;
          cancelled.value = true;
          this._onDeleteFailed(id);
        },
      });

      const response = await firstValueFrom(
        this.applicationsApi.applicationsControllerDelete(id, undefined, services),
      );

      const outcome = outcomeOf(response);
      this.notificationService.add({
        title: `Deleting ${appName}`,
        body: ['The application is being removed.', outcomeText(outcome)].join(' ').trim(),
        link: { label: 'View applications', route: '/apps/applications' },
        type: 'info',
        source: 'websocket',
        category: 'app-delete',
      });

      const operationId = response?.operation?.id;
      if (operationId) {
        this._pollDeleteOperation(id, operationId, cancelled, appName);
      }
      return outcome;
    } catch (error: any) {
      const errorMessage =
        error?.error?.message || error?.message || 'Failed to delete application';
      console.error('Failed to delete application:', error);
      this._deletingAppIds.delete(id);
      if (statusBefore) this._updateAppStatus(id, statusBefore);
      this.error.set(errorMessage);
      throw error;
    }
  }

  private _onDeleteCompleted(appId: string): void {
    this._deletingAppIds.delete(appId);
    this._deletedAppIds.add(appId);
    this._deleteProgress.set(null);
    this.applicationsList.update((apps) => apps.filter((a) => a.id !== appId));
    if (this.selectedApplicationSignal()?.id === appId) {
      this.selectedApplicationSignal.set(null);
    }
    this.wsService.unsubscribeFromApp(appId);
  }

  private _onDeleteFailed(appId: string): void {
    this._deletingAppIds.delete(appId);
    this._deleteProgress.set(null);
    this._updateAppStatus(appId, ApplicationStatusEnum.Failed);
    this.wsService.unsubscribeFromApp(appId);
  }

  private _pollDeleteOperation(
    appId: string,
    operationId: string,
    cancelled: { value: boolean },
    appName: string,
  ): void {
    const POLL_INTERVAL = 3000;
    const MAX_POLLS = 60;
    let pollCount = 0;

    const poll = async (): Promise<void> => {
      if (cancelled.value || pollCount >= MAX_POLLS) return;
      pollCount++;
      try {
        const result = await firstValueFrom(
          this.http.get<{ status: string }>(
            `${this.appConfig.apiBaseUrl}/api/v1/operations/${operationId}`,
          ),
        );
        if (cancelled.value) return;
        if (result.status === 'COMPLETED') {
          cancelled.value = true;
          this._onDeleteCompleted(appId);
          return;
        }
        if (result.status === 'FAILED') {
          cancelled.value = true;
          this._onDeleteFailed(appId);
          return;
        }
      } catch (err: any) {
        if (cancelled.value) return;
        // 404 means the operation record was cleaned up — deletion completed
        if (err?.status === 404) {
          cancelled.value = true;
          this.notificationService.add({
            title: `${appName} deleted`,
            body: 'The application and all its resources have been removed.',
            link: { label: 'View applications', route: '/apps/applications' },
            type: 'success',
            inInbox: true,
            source: 'websocket',
            category: 'app-delete',
          });
          this._onDeleteCompleted(appId);
          return;
        }
        // other errors: ignore and retry
      }
      setTimeout(() => poll(), POLL_INTERVAL);
    };

    setTimeout(() => poll(), POLL_INTERVAL);
  }

  trackBundleUninstall(componentIds: string[], operationId?: string, bundleName?: string): void {
    const ids = componentIds.filter(Boolean);
    if (ids.length === 0) return;

    for (const id of ids) {
      this._deletingAppIds.add(id);
      this._updateAppStatus(id, ApplicationStatusEnum.Deleting);
    }

    if (operationId) {
      this._pollUninstallOperation(ids, operationId, { value: false }, bundleName ?? 'Stack');
    }
  }

  private _pollUninstallOperation(
    componentIds: string[],
    operationId: string,
    cancelled: { value: boolean },
    bundleName: string,
  ): void {
    const POLL_INTERVAL = 3000;
    const MAX_POLLS = 60;
    let pollCount = 0;

    const complete = (): void => {
      cancelled.value = true;
      this.notificationService.add({
        title: `${bundleName} deleted`,
        body: 'The stack and all its components have been removed.',
        link: { label: 'View applications', route: '/apps/applications' },
        type: 'success',
        inInbox: true,
        source: 'websocket',
        category: 'app-delete',
      });
      componentIds.forEach((id) => this._onDeleteCompleted(id));
    };

    const poll = async (): Promise<void> => {
      if (cancelled.value || pollCount >= MAX_POLLS) return;
      pollCount++;
      try {
        const result = await firstValueFrom(
          this.http.get<{ status: string }>(
            `${this.appConfig.apiBaseUrl}/api/v1/operations/${operationId}`,
          ),
        );
        if (cancelled.value) return;
        if (result.status === 'COMPLETED') {
          complete();
          return;
        }
        if (result.status === 'FAILED') {
          cancelled.value = true;
          componentIds.forEach((id) => this._onDeleteFailed(id));
          return;
        }
      } catch (err: any) {
        if (cancelled.value) return;
        if (err?.status === 404) {
          complete();
          return;
        }
      }
      setTimeout(() => poll(), POLL_INTERVAL);
    };

    setTimeout(() => poll(), POLL_INTERVAL);
  }

  async deploy(
    id: string,
    dto?: {
      imageRef?: string;
      commitSha?: string;
      buildId?: string;
      useCurrentImage?: boolean;
      reason?: string;
    },
  ): Promise<string | null> {
    this.error.set(null);
    const before = this.statusOf(id);
    this._updateAppStatus(id, ApplicationStatusEnum.Updating);
    try {
      const result = await firstValueFrom(
        this.applicationsApi.applicationsControllerDeploy(id, {
          imageRef: dto?.imageRef,
          commitSha: dto?.commitSha,
          buildId: dto?.buildId,
          useCurrentImage: dto?.useCurrentImage,
          reason: dto?.reason,
        }),
      );
      const operationId: string | null = result?.id ?? null;
      if (operationId) {
        this._trackOperation(id, operationId);
      }
      return operationId;
    } catch (error: any) {
      const msg = error?.error?.message || error?.message || 'Deploy failed';
      this.error.set(msg);
      if (before) this._updateAppStatus(id, before);
      throw error;
    }
  }

  async stopApplication(id: string): Promise<void> {
    this.error.set(null);
    try {
      await firstValueFrom(this.applicationsApi.applicationsControllerStop(id));
      this._updateAppStatus(id, ApplicationStatusEnum.Stopped);
    } catch (error: any) {
      const msg = error?.error?.message || error?.message || 'Stop failed';
      this.error.set(msg);
      throw error;
    }
  }

  async startApplication(id: string): Promise<void> {
    this.error.set(null);
    try {
      const app = await firstValueFrom(this.applicationsApi.applicationsControllerStart(id));
      this._updateAppInList(app);
      this.selectedApplicationSignal.set(app);
    } catch (error: any) {
      const msg = error?.error?.message || error?.message || 'Start failed';
      this.error.set(msg);
      throw error;
    }
  }

  async setDeployOnPush(id: string, enabled: boolean): Promise<void> {
    const app = await firstValueFrom(
      this.applicationsApi.applicationsControllerUpdate(id, { deployOnPush: enabled }),
    );
    this._updateAppInList(app);
    this.selectedApplicationSignal.set(app);
  }

  async rollback(id: string, revisionNumber: number, reason?: string): Promise<void> {
    this.error.set(null);
    const before = this.statusOf(id);
    this._updateAppStatus(id, ApplicationStatusEnum.RollingBack);
    try {
      await firstValueFrom(
        this.applicationsApi.applicationsControllerRollback(id, {
          revisionNumber,
          reason,
        }),
      );
    } catch (error: any) {
      const msg = error?.error?.message || error?.message || 'Rollback failed';
      this.error.set(msg);
      if (before) this._updateAppStatus(id, before);
      throw error;
    }
  }

  async reconcile(id: string): Promise<void> {
    this.error.set(null);
    try {
      await firstValueFrom(this.applicationsApi.applicationsControllerReconcile(id));
    } catch (error: any) {
      const msg = error?.error?.message || error?.message || 'Reconcile failed';
      this.error.set(msg);
      throw error;
    }
  }

  /** A release that is refused changes nothing of what runs. */
  private statusOf(id: string): Application['status'] | undefined {
    const selected = this.selectedApplicationSignal();
    const app = selected?.id === id ? selected : this.applicationsList().find((a) => a.id === id);
    return app?.status;
  }

  private _updateAppStatus(id: string, status: Application['status']): void {
    this.applicationsList.update((apps) => apps.map((a) => (a.id === id ? { ...a, status } : a)));
    if (this.selectedApplicationSignal()?.id === id) {
      this.selectedApplicationSignal.update((a) => (a ? { ...a, status } : a));
    }
  }

  private _updateAppInList(app: Application): void {
    this.applicationsList.update((apps) => apps.map((a) => (a.id === app.id ? app : a)));
  }

  private _trackOperation(appId: string, operationId: string): void {
    this.wsService.ensureAppSubscription(appId);
    const matches = (e: { appId: string; operationId: string; operationType: string }) => {
      if (e.appId !== appId) return false;
      if (e.operationId !== operationId) return false;
      const type = (e.operationType ?? '').toLowerCase();
      return type === 'deploy_application' || type === 'rollback_application';
    };
    this.wsService.onGlobalOperationProgress((e) => {
      if (!matches(e)) return;
      this._updateAppStatus(appId, ApplicationStatusEnum.Updating);
    });
    this.wsService.onGlobalOperationCompleted((e) => {
      if (!matches(e)) return;
      if (e.applicationStatus) {
        this._updateAppStatus(appId, e.applicationStatus as Application['status']);
      }
      if (e.imageRef) {
        this.applicationsList.update((apps) =>
          apps.map((a) => (a.id === appId ? { ...a, imageRef: e.imageRef } : a)),
        );
        if (this.selectedApplicationSignal()?.id === appId) {
          this.selectedApplicationSignal.update((a) => (a ? { ...a, imageRef: e.imageRef } : a));
        }
      }
    });
    this.wsService.onGlobalOperationFailed((e) => {
      if (!matches(e)) return;
      this._updateAppStatus(appId, ApplicationStatusEnum.Failed);
    });
  }

  async getRemovalPreview(applicationId: string): Promise<RemovalPreview> {
    const url = `${this.appConfig.apiBaseUrl}/api/v1/applications/${applicationId}/removal-preview`;
    return firstValueFrom(this.http.get<RemovalPreview>(url));
  }

  /**
   * V3 workflow generation — Dockerfile-first, universal workflow.
   * Commits .github/workflows/flui.yml to the repo.
   */
  async generateWorkflowV3(
    applicationId: string,
    params: {
      branch: string;
      isFluiManaged?: boolean;
      force?: boolean;
      delivery?: WorkflowDelivery;
    },
  ): Promise<GenerateWorkflowResult> {
    try {
      const url = `${this.appConfig.apiBaseUrl}/api/v1/applications/${applicationId}/generate-workflow-v3`;
      const result = await firstValueFrom(this.http.post<GenerateWorkflowResult>(url, params));
      return result;
    } catch (error: any) {
      const msg = error?.error?.message || error?.message || 'Failed to generate V3 workflow';
      throw new Error(msg);
    }
  }

  async previewWorkflowV3(
    applicationId: string,
    params: { branch: string; delivery?: WorkflowDelivery },
  ): Promise<WorkflowConsent> {
    const url = `${this.appConfig.apiBaseUrl}/api/v1/applications/${applicationId}/workflow-preview`;
    return firstValueFrom(this.http.post<WorkflowConsent>(url, params));
  }

  async getBuildExpectation(applicationId: string): Promise<BuildExpectation> {
    const url = `${this.appConfig.apiBaseUrl}/api/v1/applications/${applicationId}/build-expectation`;
    return firstValueFrom(this.http.get<BuildExpectation>(url));
  }

  async getWorkflowStatus(applicationId: string): Promise<WorkflowStatusResult> {
    return firstValueFrom(
      this.applicationsApi.applicationsControllerGetWorkflowStatus(applicationId),
    );
  }

  clearError(): void {
    this.error.set(null);
  }

  // ===== LEGACY WIZARD METHODS (kept for deploy-wizard/deploy-progress compatibility) =====

  async startDeployment(
    _config: DeployWizardConfiguration,
  ): Promise<{ operationId: string; applicationId: string }> {
    throw new Error('Deploy wizard not yet migrated to new Application API');
  }

  async getDeploymentStatus(_operationId: string): Promise<void> {
    throw new Error('Deploy wizard not yet migrated to new Application API');
  }

  stopDeploymentPolling(): void {
    if (this.deploymentPollingInterval) {
      clearInterval(this.deploymentPollingInterval);
      this.deploymentPollingInterval = null;
    }
  }
}
