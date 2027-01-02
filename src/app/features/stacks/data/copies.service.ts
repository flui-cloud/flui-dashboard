import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ClustersService as ClustersApi } from '../../../core/api/api/clusters.service';
import { StacksService as StacksApi } from '../../../core/api/api/stacks.service';
import { LostApplicationsDto } from '../../../core/api/model/lostApplicationsDto';
import { CloneStackDto } from '../../../core/api/model/cloneStackDto';
import { CopyChoices, CopyPlan } from './copy-draft';
import { HeldInstance } from './held-instances';
import { isWithoutStacks } from './stack-errors';
import { CreatedStackInstanceDto } from '../../../core/api/model/createdStackInstanceDto';
import { AddressKeyDto } from '../../../core/api/model/addressKeyDto';
import { CreateStackInstanceDto } from '../../../core/api/model/createStackInstanceDto';
import { CreateStackInstanceWithDataDto } from '../../../core/api/model/createStackInstanceWithDataDto';
import { StackInstanceWithDataPlanDto } from '../../../core/api/model/stackInstanceWithDataPlanDto';
import type { RealDataPlan } from './real-data';
import type { RealDataChoices, RealDataConfirmation } from './real-data-draft';
import { StackCloneWithDataPlanDto } from '../../../core/api/model/stackCloneWithDataPlanDto';
import { StackCloneDto } from '../../../core/api/model/stackCloneDto';
import { StackClonePlanDto } from '../../../core/api/model/stackClonePlanDto';
import { StackInstanceDetailDto } from '../../../core/api/model/stackInstanceDetailDto';
import { StackInstanceDto } from '../../../core/api/model/stackInstanceDto';
import { StackInstancePlanDto } from '../../../core/api/model/stackInstancePlanDto';
import { StackInstanceRemovalPreviewDto } from '../../../core/api/model/stackInstanceRemovalPreviewDto';

export type Instance = StackInstanceDto;
export type CreatedInstance = CreatedStackInstanceDto;
export type InstanceDetail = StackInstanceDetailDto;
export type InstancePlan = StackInstancePlanDto & CopyPlan;
export type InstanceWithDataPlan = StackInstanceWithDataPlanDto & CopyPlan;
export type InstanceRemoval = StackInstanceRemovalPreviewDto;
export type PlannedLastBackup = StackInstanceRemovalPreviewDto['lastBackup'];
export type Clone = StackCloneDto;
export type ClonePlan = StackClonePlanDto & CopyPlan;
export type CloneWithDataPlan = StackCloneWithDataPlanDto & CopyPlan;
export type InstanceRequest = CopyChoices &
  Pick<CreateStackInstanceDto, 'expiresAt' | 'originKey' | 'network' | 'signIn'>;
export type AddressKey = AddressKeyDto;
export type CloneRequest = CloneStackDto;

/** A stack is named by its project and its id, an instance too: it can outlive its stack. */
export interface Placed {
  readonly projectId: string;
  readonly id: string;
}

/** Copies of a stack: temporary instances, and permanent ones while they are being made. */
/** What deleting a cluster takes along. */
export interface TakenByCluster {
  instances: HeldInstance[];
  applications: LostApplicationsDto | null;
}

@Injectable({ providedIn: 'root' })
export class CopiesService {
  private readonly api = inject(StacksApi);
  private readonly clusters = inject(ClustersApi);

  instances(stack: Placed, includeRemoved = false): Promise<Instance[]> {
    return firstValueFrom(
      this.api.stackInstancesControllerList(
        stack.projectId,
        stack.id,
        includeRemoved ? 'true' : undefined,
      ),
    );
  }

  planInstance(stack: Placed, request: InstanceRequest): Promise<InstancePlan> {
    return firstValueFrom(
      this.api.stackInstancesControllerPlan(stack.projectId, stack.id, request),
    );
  }

  createInstance(stack: Placed, request: InstanceRequest): Promise<CreatedInstance> {
    return firstValueFrom(
      this.api.stackInstancesControllerCreate(stack.projectId, stack.id, {
        ...request,
        via: 'dashboard',
      }),
    );
  }

  /** The databases of the original are asked how big they are; nothing is copied. */
  planInstanceWithData(
    stack: Placed,
    request: InstanceRequest & RealDataChoices,
  ): Promise<InstanceWithDataPlan> {
    return firstValueFrom(
      this.api.stackInstancesControllerPlanWithData(stack.projectId, stack.id, request),
    );
  }

  createInstanceWithData(
    stack: Placed,
    request: InstanceRequest & RealDataConfirmation,
  ): Promise<CreatedInstance> {
    const body: CreateStackInstanceWithDataDto = { ...request, via: 'dashboard' };
    return firstValueFrom(
      this.api.stackInstancesControllerCreateWithData(stack.projectId, stack.id, body),
    );
  }

  planRealData({ projectId, id }: Placed, choices: RealDataChoices): Promise<RealDataPlan> {
    return firstValueFrom(this.api.stackInstanceControllerPlanDataAgain(projectId, id, choices));
  }

  takeRealData({ projectId, id }: Placed, request: RealDataConfirmation): Promise<InstanceDetail> {
    return firstValueFrom(this.api.stackInstanceControllerRecreateWithData(projectId, id, request));
  }

  instance({ projectId, id }: Placed): Promise<InstanceDetail> {
    return firstValueFrom(this.api.stackInstanceControllerGet(projectId, id));
  }

  /** Each works for whoever asks, and for a while only: asked for when somebody wants them. */
  async addressKeys({ projectId, id }: Placed): Promise<AddressKey[]> {
    return (await firstValueFrom(this.api.addressKeysControllerOf(projectId, id))).keys;
  }

  extend({ projectId, id }: Placed, expiresAt: string): Promise<InstanceDetail> {
    return firstValueFrom(this.api.stackInstanceControllerUpdate(projectId, id, { expiresAt }));
  }

  /**
   * `dataChecked` only when a person says so: it starts on data a release may have left half changed.
   * `saveData` saves everything on its volumes first.
   */
  changeVersions(
    { projectId, id }: Placed,
    versions: CopyChoices['versions'],
    { dataChecked, saveData }: { dataChecked?: boolean; saveData?: boolean },
  ): Promise<InstanceDetail> {
    return firstValueFrom(
      this.api.stackInstanceControllerUpdate(projectId, id, {
        versions,
        ...(dataChecked ? { dataChecked } : {}),
        ...(saveData ? { saveData } : {}),
      }),
    );
  }

  retry({ projectId, id }: Placed, dataChecked: boolean): Promise<InstanceDetail> {
    return firstValueFrom(
      this.api.stackInstanceControllerRetry(projectId, id, dataChecked ? { dataChecked } : {}),
    );
  }

  sleep({ projectId, id }: Placed): Promise<InstanceDetail> {
    return firstValueFrom(this.api.stackInstanceControllerSleep(projectId, id));
  }

  wake({ projectId, id }: Placed): Promise<InstanceDetail> {
    return firstValueFrom(this.api.stackInstanceControllerWake(projectId, id));
  }

  recreateData({ projectId, id }: Placed): Promise<InstanceDetail> {
    return firstValueFrom(this.api.stackInstanceControllerRecreateData(projectId, id));
  }

  restoreData({ projectId, id }: Placed): Promise<InstanceDetail> {
    return firstValueFrom(this.api.stackInstanceControllerRestoreSavedData(projectId, id));
  }

  removalOf({ projectId, id }: Placed): Promise<InstanceRemoval> {
    return firstValueFrom(this.api.stackInstanceControllerRemovalPreview(projectId, id));
  }

  /** Left out, an older API is asked as it always was, and one that waits for its last backup goes on waiting. */
  remove({ projectId, id }: Placed, lastBackup?: boolean): Promise<Instance> {
    return firstValueFrom(
      this.api.stackInstanceControllerRemove(
        projectId,
        id,
        lastBackup === undefined ? undefined : { lastBackup },
      ),
    );
  }

  abandon({ projectId, id }: Placed): Promise<Instance> {
    return firstValueFrom(this.api.stackInstanceControllerAbandon(projectId, id));
  }

  planClone(stack: Placed, request: CloneRequest): Promise<ClonePlan> {
    return firstValueFrom(this.api.stackClonesControllerPlan(stack.projectId, stack.id, request));
  }

  clone(stack: Placed, request: CloneRequest): Promise<Clone> {
    return firstValueFrom(this.api.stackClonesControllerCreate(stack.projectId, stack.id, request));
  }

  planCloneWithData(
    stack: Placed,
    request: CloneRequest & RealDataChoices,
  ): Promise<CloneWithDataPlan> {
    return firstValueFrom(
      this.api.stackClonesControllerPlanWithData(stack.projectId, stack.id, request),
    );
  }

  cloneWithData(stack: Placed, request: CloneRequest & RealDataConfirmation): Promise<Clone> {
    return firstValueFrom(
      this.api.stackClonesControllerCreateWithData(stack.projectId, stack.id, request),
    );
  }

  /** For one that stopped before it had the data: what is not said stays as it was asked before. */
  planCloneDataAgain({ projectId, id }: Placed, choices: RealDataChoices): Promise<RealDataPlan> {
    return firstValueFrom(this.api.stackClonesControllerPlanDataAgain(projectId, id, choices));
  }

  copyCloneDataAgain({ projectId, id }: Placed, request: RealDataConfirmation): Promise<Clone> {
    return firstValueFrom(this.api.stackClonesControllerCopyDataAgain(projectId, id, request));
  }

  cloning(stack: Placed): Promise<Clone> {
    return firstValueFrom(this.api.stackClonesControllerProgress(stack.projectId, stack.id));
  }

  retryClone(stack: Placed, dataChecked: boolean): Promise<Clone> {
    return firstValueFrom(
      this.api.stackClonesControllerRetry(
        stack.projectId,
        stack.id,
        dataChecked ? { dataChecked } : {},
      ),
    );
  }

  abandonClone(stack: Placed): Promise<Clone> {
    return firstValueFrom(this.api.stackClonesControllerAbandon(stack.projectId, stack.id));
  }

  /**
   * What would go with a cluster. `applications` is null when the API does not
   * say, which is not the same as none.
   */
  async onCluster(clusterId: string): Promise<TakenByCluster> {
    try {
      const answer = await firstValueFrom(
        this.clusters.clusterInstancesControllerPreview(clusterId),
      );
      return {
        instances: answer.temporaryInstances,
        applications: answer.applications ?? null,
      };
    } catch (error) {
      if (isWithoutStacks(error)) return { instances: [], applications: null };
      throw error;
    }
  }
}
