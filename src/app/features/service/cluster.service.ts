import { ProvidersService } from './providers.service';
import { Injectable, signal, computed, inject } from '@angular/core';
import { Observable, interval, map, firstValueFrom } from 'rxjs';
import {
  ClusterInfo,
  ClusterCreationStep,
  ClusterStatus,
  ClusterType,
  ProviderType,
  ClusterConfiguration,
  ClusterMetrics,
  AutoScalingConfig,
  OperationStatus,
} from '../model/cluster.models';
import { InfrastructureClustersService } from '../../core/api/api/infrastructureClusters.service';
import { InfrastructureOperationsService } from '../../core/api/api/infrastructureOperations.service';
import { VirtualInstancesService } from '../../core/api/api/virtualInstances.service';
import { ProviderManagementService } from '../../core/api/api/providerManagement.service';
import {
  CreateClusterDto,
  UpdateClusterVNetDto,
  ProviderDefinitionDto,
  ClusterResponseDto,
  FirewallRuleDto,
  HaPlanResponseDto,
} from '../../core/api/model/models';
import { InstanceWithLabels, mapClusterNodeToInstance } from '../model/instance.models';
import { InfrastructureWebSocketService } from './infrastructure-websocket.service';
import { InstallLogService } from './install-log.service';
import { ToastService } from '../../shared/services/toast.service';
import { SandboxService } from '../../core/services/sandbox.service';
import { ServerArchitecture } from '../../shared/components/architecture-badge.component';

export interface ProviderInfo {
  id: string;
  name: string;
  enabled: boolean;
  configured: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class ClusterService {
  private readonly clustersApi = inject(InfrastructureClustersService);
  private readonly operationsApi = inject(InfrastructureOperationsService);
  private readonly instancesApi = inject(VirtualInstancesService);
  private readonly providersApi = inject(ProviderManagementService);
  private readonly providersService = inject(ProvidersService);
  private readonly infrastructureWs = inject(InfrastructureWebSocketService);
  private readonly installLogApi = inject(InstallLogService);
  private readonly sandbox = inject(SandboxService);
  private readonly toast = inject(ToastService);
  private readonly announcedDeletions = new Set<string>();

  private readonly clusterInfo = signal<ClusterInfo | null>(null);
  private readonly isLoading = signal<boolean>(false);
  private readonly error = signal<string | null>(null);
  private readonly creationSteps = signal<ClusterCreationStep[]>([]);
  private readonly currentOperationId = signal<string | null>(null);
  private readonly creationProgress = signal<number>(0);
  private readonly creationMessage = signal<string>('');
  private readonly currentStepIndex = signal<number>(0);
  private readonly totalSteps = signal<number>(0);
  private readonly currentStepProgress = signal<number>(0);
  private readonly stepMessages: Set<string> = new Set();
  private readonly operationStatus = signal<OperationStatus | null>(null);
  private readonly installLogText = signal<string>('');

  private readonly clustersList = signal<ClusterInfo[]>([]);
  private readonly selectedClusterId = signal<string | null>(null);
  private readonly listLoading = signal<boolean>(false);
  private readonly listError = signal<string | null>(null);

  private readonly providersList = signal<ProviderInfo[]>([]);
  private readonly providersLoading = signal<boolean>(false);
  private readonly providersError = signal<string | null>(null);
  private readonly errorCode = signal<string | null>(null);

  readonly cluster = this.clusterInfo.asReadonly();
  readonly loading = this.isLoading.asReadonly();
  readonly errorMessage = this.error.asReadonly();
  readonly lastErrorCode = this.errorCode.asReadonly();
  readonly steps = this.creationSteps.asReadonly();
  readonly progress = this.creationProgress.asReadonly();
  readonly progressMessage = this.creationMessage.asReadonly();
  readonly stepIndex = this.currentStepIndex.asReadonly();
  readonly stepsTotal = this.totalSteps.asReadonly();
  readonly stepProgress = this.currentStepProgress.asReadonly();
  readonly operation = this.operationStatus.asReadonly();
  /** Bootstrap output tailed live from the master node while it's created — see InstallLogService on the API side. */
  readonly installLog = this.installLogText.asReadonly();

  private readonly deletionProgressMap = signal<Record<string, number>>({});
  readonly deletionProgress = this.deletionProgressMap.asReadonly();

  private readonly attachVNetInProgress = signal<boolean>(false);
  private readonly attachVNetProgressSig = signal<number>(0);
  private readonly attachVNetMessageSig = signal<string>('');
  private readonly attachVNetCurrentStepSig = signal<number>(0);
  private readonly attachVNetTotalStepsSig = signal<number>(0);
  private readonly attachVNetErrorSig = signal<string | null>(null);
  readonly attachVNetRunning = this.attachVNetInProgress.asReadonly();
  readonly attachVNetProgress = this.attachVNetProgressSig.asReadonly();
  readonly attachVNetMessage = this.attachVNetMessageSig.asReadonly();
  readonly attachVNetCurrentStep = this.attachVNetCurrentStepSig.asReadonly();
  readonly attachVNetTotalSteps = this.attachVNetTotalStepsSig.asReadonly();
  readonly attachVNetError = this.attachVNetErrorSig.asReadonly();

  readonly clusters = this.clustersList.asReadonly();
  readonly selectedId = this.selectedClusterId.asReadonly();
  readonly listIsLoading = this.listLoading.asReadonly();
  readonly listErrorMessage = this.listError.asReadonly();

  readonly providers = this.providersList.asReadonly();
  readonly providersIsLoading = this.providersLoading.asReadonly();
  readonly providersErrorMessage = this.providersError.asReadonly();

  private readonly clusterNodes = signal<InstanceWithLabels[]>([]);
  readonly nodes = this.clusterNodes.asReadonly();
  private readonly nodesLoading = signal<boolean>(false);
  readonly nodesIsLoading = this.nodesLoading.asReadonly();
  private readonly nodesError = signal<string | null>(null);
  readonly nodesErrorMessage = this.nodesError.asReadonly();

  readonly hasCluster = computed(() => !!this.clusterInfo());
  readonly isClusterActive = computed(() => this.clusterInfo()?.status === ClusterStatus.ACTIVE);
  readonly isClusterCreating = computed(
    () => this.clusterInfo()?.status === ClusterStatus.CREATING,
  );
  readonly hasClusters = computed(() => this.clustersList().length > 0);
  readonly selectedCluster = computed(() => {
    const id = this.selectedClusterId();
    if (!id) return null;
    return this.clustersList().find((c) => c.id === id) || null;
  });

  readonly hasConfiguredProviders = computed(() =>
    this.providersList().some((p) => p.configured && p.enabled),
  );
  readonly configuredProvidersCount = computed(
    () => this.providersList().filter((p) => p.configured && p.enabled).length,
  );
  readonly enabledProviders = computed(() => this.providersList().filter((p) => p.enabled));

  async loadProviders(): Promise<void> {
    this.providersLoading.set(true);
    this.providersError.set(null);

    try {
      const availableProviders = await firstValueFrom(
        this.providersApi.managementControllerGetAvailableProviders(),
      );

      const providersWithConfig: ProviderInfo[] = await Promise.all(
        availableProviders.map(async (provider: ProviderDefinitionDto) => {
          const providerId = provider.id;
          let isConfigured = false;

          try {
            const config = await firstValueFrom(
              this.providersApi.managementControllerGetProviderConfiguration(providerId),
            );

            isConfigured = config?.status === 'active';
          } catch {
            isConfigured = false;
          }

          return {
            id: providerId,
            name: provider.displayName || provider.name,
            enabled: provider.enabled,
            configured: isConfigured,
          };
        }),
      );

      this.providersList.set(providersWithConfig);
    } catch (error: any) {
      const errorMessage = error?.error?.message || error.message || 'Failed to load providers';
      console.error('❌ Failed to load providers:', error);
      this.providersError.set(errorMessage);
      throw error;
    } finally {
      this.providersLoading.set(false);
    }
  }

  getConfiguredProvidersCount(): number {
    return this.configuredProvidersCount();
  }

  getConfiguredProviders(): ProviderInfo[] {
    return this.providersList().filter((p) => p.configured && p.enabled);
  }

  private setError(error: any, fallback: string): string {
    const message = error?.error?.message || error?.message || fallback;
    this.error.set(message);
    this.errorCode.set(error?.error?.code ?? null);
    return message;
  }

  async loadClusterInfo(): Promise<ClusterInfo> {
    this.isLoading.set(true);
    this.error.set(null);

    try {
      await this.delay(800);

      const cluster = this.clusterInfo();
      if (!cluster) {
        throw new Error('Cluster not found');
      }

      return cluster;
    } catch (error: any) {
      this.error.set(error.message || 'Failed to load cluster info');
      throw error;
    } finally {
      this.isLoading.set(false);
    }
  }

  async updateSshTarget(
    clusterId: string,
    target: { host?: string; port: number; user: string },
  ): Promise<void> {
    const byos: Record<string, string | number> = {
      port: target.port,
      user: target.user,
    };
    if (target.host) byos['host'] = target.host;
    await firstValueFrom(
      this.clustersApi.clustersControllerUpdateClusterMetadata(clusterId, {
        metadata: { byos },
      }),
    );
  }

  async createCluster(
    config: ClusterConfiguration,
  ): Promise<{ operationId: string; clusterId: string }> {
    this.isLoading.set(true);
    this.error.set(null);
    this.creationProgress.set(0);
    this.creationMessage.set('Initializing cluster creation...');

    this.stepMessages.clear();
    this.creationSteps.set([]);
    this.currentStepIndex.set(0);
    this.totalSteps.set(0);
    this.currentStepProgress.set(0);
    this.installLogText.set('');

    try {
      const createClusterDto: CreateClusterDto = {
        name: config.name,
        provider: config.provider as CreateClusterDto.ProviderEnum,
        region: config.region,
        nodeSize: config.nodeTypeId,
        workerCount: config.highAvailability ? 0 : Math.max(config.minNodes - 1, 0),
        ...(config.highAvailability
          ? {
              highAvailability: CreateClusterDto.HighAvailabilityEnum.ThreeLocations,
              shapes: config.highAvailability.shapes,
              completeLater: config.highAvailability.completeLater,
            }
          : { minNodes: config.minNodes, maxNodes: config.maxNodes }),
        sshKeys: config.sshKeys,
        diskSizeGb: config.diskSizeGb,
        vnetConfig: config.vnetConfig,
        firewallRules: config.firewallRules as Array<FirewallRuleDto> | undefined,
        endpointHostnameMode: config.endpointHostnameMode,
        sharedStorageEnabled: config.sharedStorageEnabled,
        sharedStorageVolumeSizeGb: config.sharedStorageVolumeSizeGb,
      };

      const response = await firstValueFrom(
        this.clustersApi.clustersControllerCreateCluster(createClusterDto),
      );

      this.currentOperationId.set(response.operation_id);
      // Master-node creation only, for now — the install log pane has nothing
      // to show for other operation types.
      this.infrastructureWs.subscribeToOperation(response.operation_id, {
        onLog: (dto) => this.installLogText.update((text) => text + dto.chunk),
      });

      const newCluster: ClusterInfo = {
        id: response.cluster_id,
        name: config.name,
        status: ClusterStatus.CREATING,
        provider: config.provider,
        region: config.region,
        nodeCount: 0,
        minNodes: config.minNodes,
        maxNodes: config.maxNodes,

        createdAt: new Date(),
        lastActivity: new Date(),
        version: 'v1.28.4',
      };

      this.clusterInfo.set(newCluster);

      this.pollOperationStatus(response.operation_id, response.cluster_id);

      return {
        operationId: response.operation_id,
        clusterId: response.cluster_id,
      };
    } catch (error: any) {
      const errorMessage = error?.error?.message || error.message || 'Failed to create cluster';
      console.error('❌ Cluster creation failed:', error);
      this.error.set(errorMessage);
      this.creationMessage.set(errorMessage);
      throw error;
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Covers a page reload or a direct/shared link to the progress page: the WS
   * subscription only sees chunks from here on, so whatever was captured
   * before this page existed would otherwise never show. Only fills in an
   * empty pane — never overwrites text a WS chunk may have already appended
   * while this request was in flight, and a 404 (nothing captured yet, or
   * never will be for this operation type) is silently ignored.
   */
  private seedInstallLogFromApi(operationId: string): void {
    this.installLogApi.download(operationId).subscribe({
      next: (blob) =>
        void blob.text().then((text) => {
          this.installLogText.update((current) => current || text);
        }),
      error: () => {
        /* nothing captured (yet, or ever) for this operation — fine */
      },
    });
  }

  private addDynamicStep(
    currentStepId: string,
    stepDescription: string,
    currentStepIndex: number,
    totalSteps: number,
    currentStepProgress: number,
    overallProgress: number,
  ): void {
    if (!currentStepId || currentStepId.trim() === '') return;

    if (this.stepMessages.has(currentStepId)) {
      const steps = this.creationSteps();
      const existingStep = steps.find((s) => s.id === currentStepId);
      if (existingStep?.status === 'running') {
        this.updateCreationStep(existingStep.id, {
          description: `Step ${currentStepIndex + 1} of ${totalSteps}`,
        });
      }
    } else {
      this.stepMessages.add(currentStepId);

      const steps = this.creationSteps();
      if (steps.length > 0) {
        const lastStep = steps.at(-1)!;
        if (lastStep.status === 'running') {
          this.updateCreationStep(lastStep.id, {
            status: 'completed',
            completedAt: new Date(),
          });
        }
      }

      const newStep: ClusterCreationStep = {
        id: currentStepId,
        title: stepDescription || currentStepId,
        description: `Step ${currentStepIndex + 1} of ${totalSteps}`,
        status: 'running',
        startedAt: new Date(),
      };

      this.creationSteps.update((currentSteps) => [...currentSteps, newStep]);
    }
  }

  private async pollOperationStatus(
    operationId: string,
    clusterId: string,
    operationType: 'create' | 'delete' | 'stop' | 'start' = 'create',
  ): Promise<void> {
    const POLL_INTERVAL = 3000;
    const MAX_POLLS = 600;
    let pollCount = 0;

    const operationMessages = {
      create: {
        timeout: 'Cluster creation timeout. Please check the cluster status manually.',
        success: 'Cluster created successfully!',
        failed: 'Cluster creation failed',
        inProgress: 'Creating cluster...',
      },
      delete: {
        timeout: 'Cluster deletion timeout. Please check the cluster status manually.',
        success: 'Cluster deleted successfully!',
        failed: 'Cluster deletion failed',
        inProgress: 'Deleting cluster...',
      },
      stop: {
        timeout: 'Cluster stop timeout. Please check the cluster status manually.',
        success: 'Cluster stopped successfully!',
        failed: 'Cluster stop operation failed',
        inProgress: 'Stopping cluster...',
      },
      start: {
        timeout: 'Cluster start timeout. Please check the cluster status manually.',
        success: 'Cluster started successfully!',
        failed: 'Cluster start operation failed',
        inProgress: 'Starting cluster...',
      },
    };

    const messages = operationMessages[operationType];

    const poll = async (): Promise<void> => {
      if (pollCount >= MAX_POLLS) {
        this.error.set(messages.timeout);
        this.creationMessage.set('Operation timeout');
        this.infrastructureWs.unsubscribeFromOperation(operationId);
        return;
      }

      pollCount++;

      try {
        const statusResponse = await firstValueFrom(
          this.operationsApi.infrastructureOperationsControllerGetOperationStatus(operationId),
        );

        const status = statusResponse as OperationStatus;

        this.operationStatus.set(status);

        this.creationProgress.set(status.progress);
        this.currentStepIndex.set(status.currentStepIndex);
        this.totalSteps.set(status.totalSteps);
        this.currentStepProgress.set(status.currentStepProgress);

        const stepDescription = status.metadata?.stepDescription || messages.inProgress;
        if (status.totalSteps > 0) {
          this.creationMessage.set(
            `Step ${status.currentStepIndex + 1}/${status.totalSteps}: ${stepDescription}`,
          );
        } else {
          this.creationMessage.set(stepDescription);
        }

        this.addDynamicStep(
          status.currentStep,
          stepDescription,
          status.currentStepIndex,
          status.totalSteps,
          status.currentStepProgress,
          status.progress,
        );

        if (status.status === 'COMPLETED') {
          this.creationProgress.set(100);
          this.creationMessage.set(messages.success);
          this.completeLastRunningStep();
          this.appendFinalStep(
            messages.success,
            operationType === 'create' ? 'Your cluster is ready to use' : 'Operation completed',
          );
          this.infrastructureWs.unsubscribeFromOperation(operationId);
          await this.fetchClusterDetails(clusterId);
          return;
        } else if (status.status === 'FAILED') {
          const errorMsg = status.errorMessage || messages.failed;
          console.error(`❌ ${messages.failed}:`, errorMsg);
          this.error.set(errorMsg);
          this.creationMessage.set(errorMsg);
          this.failLastRunningStep(errorMsg);
          this.infrastructureWs.unsubscribeFromOperation(operationId);

          if (operationType === 'create' || operationType === 'delete') {
            this.clusterInfo.update((cluster) =>
              cluster ? { ...cluster, status: ClusterStatus.ERROR } : null,
            );
          }
          return;
        } else {
          setTimeout(() => poll(), POLL_INTERVAL);
        }
      } catch (error: any) {
        console.error('❌ Error polling operation status:', error);
        setTimeout(() => poll(), POLL_INTERVAL);
      }
    };

    poll();
  }

  async trackOperation(operationId: string): Promise<void> {
    const POLL_INTERVAL = 3000;
    const MAX_POLLS = 600;
    let pollCount = 0;
    let clusterId: string | null = null;

    // Idempotent re-subscribe: covers a direct/reloaded visit to the progress
    // page, where createCluster()'s own subscribeToOperation call never ran in
    // this session. Doesn't reset installLogText — createCluster() already did
    // that at the true start of the operation, and this may just be resuming it.
    this.infrastructureWs.subscribeToOperation(operationId, {
      onLog: (dto) => this.installLogText.update((text) => text + dto.chunk),
    });
    this.seedInstallLogFromApi(operationId);

    const poll = async (): Promise<void> => {
      if (pollCount >= MAX_POLLS) {
        this.error.set('Operation timeout. Please check the status manually.');
        this.creationMessage.set('Operation timeout');
        return;
      }

      pollCount++;

      try {
        const statusResponse = await firstValueFrom(
          this.operationsApi.infrastructureOperationsControllerGetOperationStatus(operationId),
        );

        const status = statusResponse as OperationStatus;
        this.operationStatus.set(status);

        if (!clusterId && status.metadata?.['clusterId']) {
          clusterId = status.metadata['clusterId'];
        }

        this.creationProgress.set(status.progress);
        this.currentStepIndex.set(status.currentStepIndex);
        this.totalSteps.set(status.totalSteps);
        this.currentStepProgress.set(status.currentStepProgress);

        const stepDescription = status.metadata?.stepDescription || 'Processing...';
        if (status.totalSteps > 0) {
          this.creationMessage.set(
            `Step ${status.currentStepIndex + 1}/${status.totalSteps}: ${stepDescription}`,
          );
        } else {
          this.creationMessage.set(stepDescription);
        }

        this.addDynamicStep(
          status.currentStep,
          stepDescription,
          status.currentStepIndex,
          status.totalSteps,
          status.currentStepProgress,
          status.progress,
        );

        if (status.status === 'COMPLETED') {
          this.creationProgress.set(100);
          this.creationMessage.set('Operation completed successfully!');
          this.completeLastRunningStep();
          this.appendFinalStep('Operation completed successfully!', 'Your cluster is ready to use');
          this.infrastructureWs.unsubscribeFromOperation(operationId);

          if (clusterId) {
            await this.fetchClusterDetails(clusterId);
          }
          return;
        } else if (status.status === 'FAILED') {
          const errorMsg = status.errorMessage || 'Operation failed';
          console.error('❌ Operation failed:', errorMsg);
          this.error.set(errorMsg);
          this.creationMessage.set(errorMsg);
          this.failLastRunningStep(errorMsg);
          this.infrastructureWs.unsubscribeFromOperation(operationId);

          if (clusterId) {
            this.clusterInfo.update((cluster) =>
              cluster ? { ...cluster, status: ClusterStatus.ERROR } : null,
            );
          }
          return;
        } else {
          setTimeout(() => poll(), POLL_INTERVAL);
        }
      } catch (error: any) {
        console.error('❌ Error polling operation status:', error);
        setTimeout(() => poll(), POLL_INTERVAL);
      }
    };

    poll();
  }

  private completeLastRunningStep(): void {
    const steps = this.creationSteps();
    if (steps.length === 0) {
      return;
    }
    const lastStep = steps.at(-1)!;
    if (lastStep.status === 'running') {
      this.updateCreationStep(lastStep.id, {
        status: 'completed',
        completedAt: new Date(),
      });
    }
  }

  private failLastRunningStep(errorMsg: string): void {
    const steps = this.creationSteps();
    if (steps.length === 0) {
      return;
    }
    const lastStep = steps.at(-1)!;
    if (lastStep.status === 'running') {
      this.updateCreationStep(lastStep.id, {
        status: 'error',
        details: errorMsg,
      });
    }
  }

  private appendFinalStep(title: string, description: string): void {
    const finalStep: ClusterCreationStep = {
      id: `step-final-${Date.now()}`,
      title,
      description,
      status: 'completed',
      startedAt: new Date(),
      completedAt: new Date(),
    };
    this.creationSteps.update((currentSteps) => [...currentSteps, finalStep]);
  }

  private async fetchClusterDetails(clusterId: string): Promise<void> {
    try {
      const clusterResponse = await firstValueFrom(
        this.clustersApi.clustersControllerGetCluster(clusterId),
      );

      const updatedCluster: ClusterInfo = {
        id: clusterResponse.id,
        name: clusterResponse.name,
        status: this.mapApiStatusToClusterStatus(clusterResponse.status),
        statusReason: clusterResponse.statusReason,
        clusterType: clusterResponse.clusterType as ClusterType,
        provider: clusterResponse.provider as ProviderType,
        region: clusterResponse.region,
        nodeCount: clusterResponse.nodeCount,
        minNodes: clusterResponse.minNodes,
        maxNodes: clusterResponse.maxNodes,
        autoScalingEnabled: clusterResponse.autoscalingEnabled,
        masterIpAddress: clusterResponse.masterIpAddress,
        version: clusterResponse.k3sVersion,
        createdAt: new Date(clusterResponse.createdAt),
        lastActivity: new Date(clusterResponse.updatedAt),
        vnetId: clusterResponse.vnetId,
        vnetName: clusterResponse.vnetName,
      };

      this.clusterInfo.set(updatedCluster);
    } catch (error: any) {
      console.error('❌ Error fetching cluster details:', error);
      this.error.set('Cluster created but failed to fetch details');
    }
  }

  isByosCluster(): boolean {
    return String(this.clusterInfo()?.provider ?? '').toLowerCase() === 'byos';
  }

  async issueJoinToken(
    clusterId: string,
    opts: { masterIp?: string; nodeNetwork?: string },
  ): Promise<{
    token: string;
    command: string;
    expiresAt: string;
    masterIp: string;
    nodeNetwork?: string;
    serverName: string;
  }> {
    return firstValueFrom(this.clustersApi.clustersControllerIssueJoinToken(clusterId, opts));
  }

  async highAvailabilityPlan(query: {
    provider: string;
    region: string;
    shapes: string[];
    completeLater: boolean;
  }): Promise<HaPlanResponseDto> {
    return firstValueFrom(
      this.clustersApi.clustersControllerHighAvailabilityPlan(
        query.provider as CreateClusterDto.ProviderEnum,
        query.region,
        query.shapes.join(','),
        query.completeLater,
      ),
    );
  }

  async ensureByosVNet(
    clusterId: string,
    ipRange?: string,
  ): Promise<{
    vnetId: string;
    subnetId: string;
    ipRange: string;
    attachedNodes: number;
    warnings: string[];
  }> {
    return firstValueFrom(
      this.clustersApi.clustersControllerEnsureByosVNet(clusterId, ipRange ? { ipRange } : {}),
    );
  }

  async loadClusterNodes(clusterId: string): Promise<void> {
    this.nodesLoading.set(true);
    this.nodesError.set(null);

    try {
      // A demo guest reads the cluster's own nodes: the provider's server list
      // answers them from the example world, which is not this cluster.
      if (this.isByosCluster() || this.sandbox.inSandbox()) {
        const nodes = await firstValueFrom(
          this.clustersApi.clustersControllerGetClusterNodes(clusterId),
        );
        this.clusterNodes.set(
          numberWorkers(
            (Array.isArray(nodes) ? nodes : []).map((n) => mapClusterNodeToInstance(n, clusterId)),
          ),
        );
        return;
      }

      const response = await firstValueFrom(
        this.instancesApi.instancesControllerFindAll(
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          clusterId,
          undefined,
          true,
        ),
      );

      if (response.partialErrors && response.partialErrors.length > 0) {
        console.warn('Partial errors loading nodes:', response.partialErrors);
      }

      this.clusterNodes.set(response.data as InstanceWithLabels[]);
      void this.attachNodeArchitectures(clusterId);
    } catch (error: any) {
      console.error('❌ Failed to load cluster nodes:', error);
      this.nodesError.set(error?.message || 'Failed to load cluster nodes');
      this.clusterNodes.set([]);
      throw error;
    } finally {
      this.nodesLoading.set(false);
    }
  }

  /** The provider's server list does not name the CPU architecture; the cluster's own nodes do. */
  private async attachNodeArchitectures(clusterId: string): Promise<void> {
    let nodes: { serverName?: string; architecture?: ServerArchitecture | null }[];
    try {
      const answer = await firstValueFrom(
        this.clustersApi.clustersControllerGetClusterNodes(clusterId),
      );
      nodes = Array.isArray(answer) ? answer : [];
    } catch {
      return;
    }
    const byName = new Map(
      nodes
        .filter((n) => n.serverName && n.architecture)
        .map((n) => [n.serverName!, n.architecture!]),
    );
    if (byName.size === 0 || this.clusterInfo()?.id !== clusterId) return;
    this.clusterNodes.update((current) =>
      current.map((node) => {
        const architecture = byName.get(node.name) ?? byName.get(node.displayName ?? '');
        return architecture ? { ...node, architecture } : node;
      }),
    );
  }

  clearClusterNodes(): void {
    this.clusterNodes.set([]);
    this.nodesError.set(null);
  }

  private mapApiStatusToClusterStatus(apiStatus: string): ClusterStatus {
    switch (apiStatus.toLowerCase()) {
      case 'creating':
        return ClusterStatus.CREATING;
      case 'ready':
        return ClusterStatus.ACTIVE;
      case 'scaling':
        return ClusterStatus.SCALING;
      case 'error':
        return ClusterStatus.ERROR;
      case 'deleting':
        return ClusterStatus.DELETING;
      case 'deletion_failed':
        return ClusterStatus.DELETION_FAILED;
      case 'deleted':
        return ClusterStatus.NO_CLUSTER;
      case 'stopped':
        return ClusterStatus.STOPPED;
      case 'stopping':
        return ClusterStatus.STOPPING;
      case 'starting':
        return ClusterStatus.STARTING;
      default:
        return ClusterStatus.ERROR;
    }
  }

  async loadClusters(): Promise<void> {
    this.listLoading.set(true);
    this.listError.set(null);

    try {
      const response = await firstValueFrom(this.clustersApi.clustersControllerListClusters());

      const clusters: ClusterInfo[] = response.map((cluster: ClusterResponseDto) => ({
        id: cluster.id,
        name: cluster.name,
        status: this.mapApiStatusToClusterStatus(cluster.status),
        statusReason: cluster.statusReason,
        clusterType: cluster.clusterType as ClusterType,
        provider: cluster.provider as ProviderType,
        region: cluster.region,
        nodeCount: cluster.nodeCount,
        minNodes: cluster.minNodes,
        maxNodes: cluster.maxNodes,
        autoScalingEnabled: cluster.autoscalingEnabled,
        masterIpAddress: cluster.masterIpAddress,
        version: cluster.k3sVersion,
        createdAt: new Date(cluster.createdAt),
        lastActivity: new Date(cluster.updatedAt),
        vnetId: cluster.vnetId,
        vnetName: cluster.vnetName,
      }));

      this.clustersList.set(clusters);
    } catch (error: any) {
      const errorMessage = error?.error?.message || error.message || 'Failed to load clusters';
      console.error('❌ Failed to load clusters:', error);
      this.listError.set(errorMessage);
      throw error;
    } finally {
      this.listLoading.set(false);
    }
  }

  async selectCluster(clusterId: string): Promise<void> {
    this.isLoading.set(true);
    this.error.set(null);
    this.errorCode.set(null);
    this.selectedClusterId.set(clusterId);

    try {
      const clusterResponse = await firstValueFrom(
        this.clustersApi.clustersControllerGetCluster(clusterId),
      );

      const clusterDetails: ClusterInfo = {
        id: clusterResponse.id,
        name: clusterResponse.name,
        status: this.mapApiStatusToClusterStatus(clusterResponse.status),
        statusReason: clusterResponse.statusReason,
        clusterType: clusterResponse.clusterType as ClusterType,
        provider: clusterResponse.provider as ProviderType,
        region: clusterResponse.region,
        nodeCount: clusterResponse.nodeCount,
        minNodes: clusterResponse.minNodes,
        maxNodes: clusterResponse.maxNodes,
        autoScalingEnabled: clusterResponse.autoscalingEnabled,
        masterIpAddress: clusterResponse.masterIpAddress,
        version: clusterResponse.k3sVersion,
        createdAt: new Date(clusterResponse.createdAt),
        lastActivity: new Date(clusterResponse.updatedAt),
        vnetId: clusterResponse.vnetId,
        vnetName: clusterResponse.vnetName,
      };

      this.clusterInfo.set(clusterDetails);

      this.clustersList.update((clusters) =>
        clusters.map((c) => (c.id === clusterId ? clusterDetails : c)),
      );
    } catch (error: any) {
      console.error('❌ Failed to load cluster details:', error);
      this.setError(error, 'Failed to load cluster details');
      throw error;
    } finally {
      this.isLoading.set(false);
    }
  }

  async deleteCluster(clusterId: string, removeAnyway = false): Promise<{ operationId: string }> {
    this.isLoading.set(true);
    this.error.set(null);
    let queuedOperation = '';

    this.infrastructureWs.subscribeToResource(clusterId, {
      onProgress: (dto) => {
        this.deletionProgressMap.update((map) => ({ ...map, [clusterId]: dto.percentage }));
      },
      onCompleted: () => {
        this.infrastructureWs.unsubscribeFromResource(clusterId);
        void this.announceGivenBack(queuedOperation);
        this.deletionProgressMap.update((map) => {
          const next = { ...map };
          delete next[clusterId];
          return next;
        });
        this.clustersList.update((clusters) => clusters.filter((c) => c.id !== clusterId));
        if (this.clusterInfo()?.id === clusterId) {
          this.clusterInfo.set(null);
        }
      },
      onFailed: (dto) => {
        this.infrastructureWs.unsubscribeFromResource(clusterId);
        this.deletionProgressMap.update((map) => {
          const next = { ...map };
          delete next[clusterId];
          return next;
        });
        this.markDeletionFailed(clusterId, queuedOperation, dto.error);
      },
    });

    try {
      const response = await firstValueFrom(
        this.clustersApi.clustersControllerDeleteCluster(clusterId, removeAnyway || undefined),
      );

      this.clustersList.update((clusters) =>
        clusters.map((c) => (c.id === clusterId ? { ...c, status: ClusterStatus.DELETING } : c)),
      );

      const current = this.clusterInfo();
      if (current?.id === clusterId) {
        this.clusterInfo.update((cluster) =>
          cluster ? { ...cluster, status: ClusterStatus.DELETING } : null,
        );
      }

      const operationId = response.operation_id || '';
      queuedOperation = operationId;

      this.pollDeletion(operationId, clusterId);

      return { operationId };
    } catch (error: any) {
      const errorMessage = error?.error?.message || error.message || 'Failed to delete cluster';
      console.error('❌ Cluster deletion failed:', error);
      this.infrastructureWs.unsubscribeFromResource(clusterId);
      this.deletionProgressMap.update((map) => {
        const next = { ...map };
        delete next[clusterId];
        return next;
      });
      this.error.set(errorMessage);
      throw error;
    } finally {
      this.isLoading.set(false);
    }
  }

  /** A cluster on the person's own servers ends by saying which servers came back, and any left to give back by hand. */
  private async announceGivenBack(operationId: string, known?: OperationStatus): Promise<void> {
    if (!operationId || this.announcedDeletions.has(operationId)) return;
    this.announcedDeletions.add(operationId);
    let status = known;
    try {
      status ??= (await firstValueFrom(
        this.operationsApi.infrastructureOperationsControllerGetOperationStatus(operationId),
      )) as OperationStatus;
    } catch {
      return;
    }
    const outcome = givenBackNotice(status?.metadata);
    if (!outcome) return;
    if (outcome.attention) {
      this.toast.showWarning({ message: outcome.message, persistent: true });
    } else {
      this.toast.showSuccess(outcome.message);
    }
  }

  private markDeletionFailed(clusterId: string, operationId: string, reason?: string | null): void {
    const failed = {
      status: ClusterStatus.DELETION_FAILED,
      statusReason: reason ?? undefined,
    };
    this.clustersList.update((clusters) =>
      clusters.map((c) => (c.id === clusterId ? { ...c, ...failed } : c)),
    );
    this.clusterInfo.update((c) => (c?.id === clusterId ? { ...c, ...failed } : c));
    if (this.announcedDeletions.has(operationId)) return;
    this.announcedDeletions.add(operationId);
    const name = this.clustersList().find((c) => c.id === clusterId)?.name ?? 'the cluster';
    this.toast.showWarning({
      message: `Deleting ${name} did not finish. ${reason ?? ''}`.trim(),
      persistent: true,
    });
  }

  private async pollDeletion(operationId: string, clusterId: string): Promise<void> {
    if (!operationId) return;

    const POLL_INTERVAL = 5000;
    const MAX_POLLS = 360;
    let polls = 0;

    const poll = async (): Promise<void> => {
      const currentCluster = this.clustersList().find((c) => c.id === clusterId);
      if (!currentCluster) return;

      if (polls >= MAX_POLLS) {
        return;
      }
      polls++;

      try {
        const status = (await firstValueFrom(
          this.operationsApi.infrastructureOperationsControllerGetOperationStatus(operationId),
        )) as OperationStatus;

        const pct = status.progress ?? 0;
        this.deletionProgressMap.update((map) => {
          const current = map[clusterId] ?? 0;
          return pct > current ? { ...map, [clusterId]: pct } : map;
        });

        if (status.status === 'COMPLETED') {
          void this.announceGivenBack(operationId, status);
          this.deletionProgressMap.update((map) => {
            const next = { ...map };
            delete next[clusterId];
            return next;
          });
          this.clustersList.update((clusters) => clusters.filter((c) => c.id !== clusterId));
          if (this.clusterInfo()?.id === clusterId) {
            this.clusterInfo.set(null);
          }
          this.infrastructureWs.unsubscribeFromResource(clusterId);
        } else if (status.status === 'FAILED') {
          this.deletionProgressMap.update((map) => {
            const next = { ...map };
            delete next[clusterId];
            return next;
          });
          this.markDeletionFailed(clusterId, operationId, status.errorMessage);
          this.infrastructureWs.unsubscribeFromResource(clusterId);
        } else {
          setTimeout(() => poll(), POLL_INTERVAL);
        }
      } catch {
        setTimeout(() => poll(), POLL_INTERVAL);
      }
    };

    setTimeout(() => poll(), POLL_INTERVAL);
  }

  async scaleCluster(nodeCount: number): Promise<void> {
    this.isLoading.set(true);
    this.error.set(null);

    try {
      await this.delay(1500);

      this.clusterInfo.update((cluster) =>
        cluster
          ? {
              ...cluster,
              status: ClusterStatus.SCALING,
              lastActivity: new Date(),
            }
          : null,
      );

      await this.delay(5000);

      this.clusterInfo.update((cluster) =>
        cluster
          ? {
              ...cluster,
              nodeCount,
              status: ClusterStatus.ACTIVE,
              lastActivity: new Date(),
            }
          : null,
      );
    } catch (error: any) {
      this.error.set(error.message || 'Failed to scale cluster');
      throw error;
    } finally {
      this.isLoading.set(false);
    }
  }

  private updateCreationStep(stepId: string, updates: Partial<ClusterCreationStep>): void {
    this.creationSteps.update((steps) =>
      steps.map((step) => (step.id === stepId ? { ...step, ...updates } : step)),
    );
  }

  getClusterMetrics(): Observable<ClusterMetrics> {
    return interval(5000).pipe(
      map(() => ({
        cpuUsage: Math.random() * 100,
        memoryUsage: Math.random() * 100,
        diskUsage: Math.random() * 100,
        networkIn: Math.random() * 1000,
        networkOut: Math.random() * 1000,
        podCount: Math.floor(Math.random() * 50) + 10,
        serviceCount: Math.floor(Math.random() * 20) + 5,
        timestamp: new Date(),
      })),
    );
  }

  async updateAutoScalingConfig(config: AutoScalingConfig): Promise<void> {
    this.isLoading.set(true);

    try {
      await this.delay(1000);

      this.clusterInfo.update((cluster) =>
        cluster
          ? {
              ...cluster,
              autoScalingEnabled: config.enabled,
              minNodes: config.minNodes,
              maxNodes: config.maxNodes,
              lastActivity: new Date(),
            }
          : null,
      );
    } catch (error: any) {
      this.error.set(error.message || 'Failed to update auto-scaling configuration');
      throw error;
    } finally {
      this.isLoading.set(false);
    }
  }

  getProviderDisplayName(provider?: ProviderType): string {
    switch (provider) {
      case ProviderType.HETZNER:
        return 'Hetzner Cloud';
      case ProviderType.CONTABO:
        return 'Contabo VPS';
      case ProviderType.SCALEWAY:
        return 'Scaleway';
      case ProviderType.OVH:
        return 'OVH Cloud';
      case ProviderType.BYOS:
        return 'Your own server';
      default:
        return provider ? this.providersService.nameOf(provider) : 'Unknown Provider';
    }
  }

  async stopCluster(clusterId: string): Promise<{ operationId: string }> {
    this.isLoading.set(true);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.clustersApi.clustersControllerStopCluster(clusterId),
      );

      this.clustersList.update((clusters) =>
        clusters.map((c) => (c.id === clusterId ? { ...c, status: ClusterStatus.STOPPING } : c)),
      );

      const current = this.clusterInfo();
      if (current?.id === clusterId) {
        this.clusterInfo.update((cluster) =>
          cluster ? { ...cluster, status: ClusterStatus.STOPPING } : null,
        );
      }

      if (response.operation_id) {
        this.pollOperationStatus(response.operation_id, clusterId, 'stop');
      }

      return { operationId: response.operation_id };
    } catch (error: any) {
      const errorMessage = error?.error?.message || error.message || 'Failed to stop cluster';
      console.error('❌ Cluster stop failed:', error);
      this.error.set(errorMessage);
      throw error;
    } finally {
      this.isLoading.set(false);
    }
  }

  async startCluster(clusterId: string): Promise<{ operationId: string }> {
    this.isLoading.set(true);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.clustersApi.clustersControllerStartCluster(clusterId),
      );

      this.clustersList.update((clusters) =>
        clusters.map((c) => (c.id === clusterId ? { ...c, status: ClusterStatus.STARTING } : c)),
      );

      const current = this.clusterInfo();
      if (current?.id === clusterId) {
        this.clusterInfo.update((cluster) =>
          cluster ? { ...cluster, status: ClusterStatus.STARTING } : null,
        );
      }

      if (response.operation_id) {
        this.pollOperationStatus(response.operation_id, clusterId, 'start');
      }

      return { operationId: response.operation_id };
    } catch (error: any) {
      const errorMessage = error?.error?.message || error.message || 'Failed to start cluster';
      console.error('❌ Cluster start failed:', error);
      this.error.set(errorMessage);
      throw error;
    } finally {
      this.isLoading.set(false);
    }
  }

  async reconcileClusterStatus(clusterId: string, autoFix: boolean = false): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.clustersApi.clustersControllerReconcileClusterStatus(
          clusterId,
          autoFix ? { autoFix: true } : undefined,
        ),
      );

      if (response.new_status && response.new_status !== response.previous_status) {
        const newStatus = this.mapApiStatusToClusterStatus(response.new_status);

        this.clustersList.update((clusters) =>
          clusters.map((c) => (c.id === clusterId ? { ...c, status: newStatus } : c)),
        );

        const current = this.clusterInfo();
        if (current?.id === clusterId) {
          this.clusterInfo.update((cluster) =>
            cluster ? { ...cluster, status: newStatus } : null,
          );
        }
      }

      return response;
    } catch (error: any) {
      console.error('❌ Cluster reconciliation failed:', error);
      this.setError(error, 'Failed to reconcile cluster status');
      throw error;
    }
  }

  setClusterStatus(status: ClusterStatus): void {
    this.clusterInfo.update((cluster) => (cluster ? { ...cluster, status } : { status }));
  }

  simulateError(message: string): void {
    this.error.set(message);
  }

  clearError(): void {
    this.error.set(null);
  }

  clearAttachVNetState(): void {
    this.attachVNetInProgress.set(false);
    this.attachVNetProgressSig.set(0);
    this.attachVNetMessageSig.set('');
    this.attachVNetCurrentStepSig.set(0);
    this.attachVNetTotalStepsSig.set(0);
    this.attachVNetErrorSig.set(null);
  }

  attachVNet(
    clusterId: string,
    payload: { vnetId: string; subnetId?: string; autoAssignIp?: boolean },
  ): { started: Promise<{ operationId: string }>; done: Promise<void> } {
    this.clearAttachVNetState();
    this.attachVNetInProgress.set(true);

    let resolveDone!: () => void;
    let rejectDone!: (err: Error) => void;
    const done = new Promise<void>((res, rej) => {
      resolveDone = res;
      rejectDone = rej;
    });

    const dto: UpdateClusterVNetDto = {
      vnetId: payload.vnetId,
      subnetId: payload.subnetId,
      autoAssignIp: payload.autoAssignIp,
    };

    const started = (async () => {
      try {
        const response = await firstValueFrom(
          this.clustersApi.clustersControllerAttachClusterToVNet(clusterId, dto),
        );

        const operationId = response.operationId;

        this.infrastructureWs.subscribeToOperation(operationId, {
          onProgress: (event) => {
            this.attachVNetProgressSig.set(event.percentage);
            this.attachVNetCurrentStepSig.set(event.currentStepIndex);
            this.attachVNetTotalStepsSig.set(event.totalSteps);
            this.attachVNetMessageSig.set(event.message);
          },
          onCompleted: () => {
            this.infrastructureWs.unsubscribeFromOperation(operationId);
            this.attachVNetProgressSig.set(100);
            this.attachVNetInProgress.set(false);
            void this.fetchClusterDetails(clusterId).finally(() => resolveDone());
          },
          onFailed: (event) => {
            this.infrastructureWs.unsubscribeFromOperation(operationId);
            this.attachVNetInProgress.set(false);
            const message = event.error || 'Failed to attach VNet';
            this.attachVNetErrorSig.set(message);
            rejectDone(new Error(message));
          },
        });

        return { operationId };
      } catch (error: any) {
        this.attachVNetInProgress.set(false);
        const message = this.mapAttachVNetError(error);
        this.attachVNetErrorSig.set(message);
        rejectDone(new Error(message));
        throw new Error(message);
      }
    })();

    return { started, done };
  }

  private mapAttachVNetError(error: unknown): string {
    const err = error as { status?: number; error?: { message?: string }; message?: string };
    const status = err?.status;
    const backendMessage = err?.error?.message || err?.message;
    if (status === 409) {
      return (
        backendMessage ||
        'Cluster is already attached to a different VNet. Detach the current VNet first (not yet supported).'
      );
    }
    if (status === 404) {
      return backendMessage || 'Cluster or VNet not found.';
    }
    if (status === 400) {
      return backendMessage || 'VNet attachment rejected by the provider.';
    }
    return backendMessage || 'Failed to attach VNet';
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/** Nodes shown without their names read "worker", "worker"; number them. */
function numberWorkers<T extends { name?: string; displayName?: string }>(nodes: T[]): T[] {
  const workers = nodes.filter((n) => n.name === 'worker').length;
  let seen = 0;
  return nodes.map((n) => {
    if (n.name !== 'worker' || workers < 2) return n;
    seen += 1;
    return { ...n, name: `worker ${seen}`, displayName: `worker ${seen}` };
  });
}

interface GivenBackServer {
  outcome?: string;
  passwordRuleKept?: boolean;
}

/** What a finished deletion has to tell: which own servers came back, or what may have stayed at the provider. Null when there is nothing to say. */
export function givenBackNotice(
  metadata: Record<string, unknown> | null | undefined,
): { message: string; attention: boolean } | null {
  const servers = metadata?.['givenBack'] as GivenBackServer[] | undefined;
  const message = metadata?.['message'];
  const left = metadata?.['leftAtProvider'];
  if (Array.isArray(left) && left.length > 0 && typeof message === 'string') {
    return { message, attention: true };
  }
  if (!Array.isArray(servers) || typeof message !== 'string') return null;
  const attention = servers.some(
    (s) => s.outcome === 'failed' || s.outcome === 'incomplete' || s.passwordRuleKept,
  );
  return { message, attention };
}
