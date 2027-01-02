import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { InferenceService } from '../../../core/api/api/inference.service';
import { ModelAccessService } from '../../../core/api/api/modelAccess.service';
import type { ClusterModelsDto } from '../../../core/api/model/clusterModelsDto';
import type { CreateInferenceConnectionDto } from '../../../core/api/model/createInferenceConnectionDto';
import type { GiveModelsDto } from '../../../core/api/model/giveModelsDto';
import type { InferenceConnectionDto } from '../../../core/api/model/inferenceConnectionDto';
import type { ModelAccessDto } from '../../../core/api/model/modelAccessDto';
import type { ModelSourceDto } from '../../../core/api/model/modelSourceDto';
import type { ModelUseDto } from '../../../core/api/model/modelUseDto';
import type { RenewedKeyDto } from '../../../core/api/model/renewedKeyDto';
import type { UpdateInferenceConnectionDto } from '../../../core/api/model/updateInferenceConnectionDto';

export type {
  ClusterModelsDto as ClusterModels,
  ModelAccessDto as ModelAccess,
  ModelSourceDto as ModelSource,
  ModelUseDto as ModelUse,
};

const NONE_GIVEN = 'NO_MODELS_GIVEN';

/** Which models the applications of a cluster may use, and what each one was given. */
@Injectable({ providedIn: 'root' })
export class ModelsService {
  private readonly api = inject(ModelAccessService);
  private readonly accounts = inject(InferenceService);

  onCluster(clusterId: string): Promise<ClusterModelsDto> {
    return firstValueFrom(this.api.modelAccessControllerOfCluster(clusterId));
  }

  removeGateway(clusterId: string): Promise<void> {
    return firstValueFrom(this.api.modelAccessControllerRemoveGateway(clusterId));
  }

  /** Null when it was given none. */
  async of(appId: string): Promise<ModelAccessDto | null> {
    try {
      return await firstValueFrom(this.api.modelAccessControllerOfApplication(appId));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.error?.code === NONE_GIVEN) return null;
      throw error;
    }
  }

  give(appId: string, asked: GiveModelsDto): Promise<ModelAccessDto> {
    return firstValueFrom(this.api.modelAccessControllerGive(appId, asked));
  }

  take(appId: string): Promise<void> {
    return firstValueFrom(this.api.modelAccessControllerTake(appId));
  }

  replaceKey(appId: string, show = false): Promise<RenewedKeyDto> {
    return firstValueFrom(this.api.modelAccessControllerRenewKey(appId, show));
  }

  usedThisMonth(appId: string, today = new Date()): Promise<ModelUseDto[]> {
    return firstValueFrom(this.api.modelAccessControllerUsage(appId, today.getUTCDate()));
  }

  connect(account: CreateInferenceConnectionDto): Promise<InferenceConnectionDto> {
    return firstValueFrom(this.accounts.inferenceControllerCreateConnection(account));
  }

  change(id: string, change: UpdateInferenceConnectionDto): Promise<InferenceConnectionDto> {
    return firstValueFrom(this.accounts.inferenceControllerChangeConnection(id, change));
  }
}
