import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { StacksService as StacksApi } from '../../../core/api/api/stacks.service';
import { AskPreviewDto } from '../../../core/api/model/askPreviewDto';
import { ForkPreviewsPlanDto } from '../../../core/api/model/forkPreviewsPlanDto';
import { PreviewPullRequestDto } from '../../../core/api/model/previewPullRequestDto';
import { SavedForkPreviewsDto } from '../../../core/api/model/savedForkPreviewsDto';
import { SavedStackPreviewsDto } from '../../../core/api/model/savedStackPreviewsDto';
import { SetForkPreviewsDto } from '../../../core/api/model/setForkPreviewsDto';
import { SetStackPreviewsDto } from '../../../core/api/model/setStackPreviewsDto';
import { StackPreviewsDto } from '../../../core/api/model/stackPreviewsDto';
import { StackPreviewsPlanDto } from '../../../core/api/model/stackPreviewsPlanDto';
import type { Placed } from './copies.service';

export type Previews = StackPreviewsDto;
export type PreviewsPlan = StackPreviewsPlanDto;
export type GoneNow = NonNullable<PreviewsPlan['removesNow']>[number];
export type PreviewNote = PreviewsPlan['noted'][number];
export type SavedPreviews = SavedStackPreviewsDto;
export type PreviewsRequest = SetStackPreviewsDto;
export type ForksPlan = ForkPreviewsPlanDto;
export type SavedForks = SavedForkPreviewsDto;
export type PullRequest = PreviewPullRequestDto;

/** Temporary instances of the pull requests of a stack: what Flui does by itself, and asking for one. */
@Injectable({ providedIn: 'root' })
export class PreviewsService {
  private readonly api = inject(StacksApi);

  read({ projectId, id }: Placed): Promise<Previews> {
    return firstValueFrom(this.api.stackPreviewsControllerGet(projectId, id));
  }

  plan({ projectId, id }: Placed, request: PreviewsRequest): Promise<PreviewsPlan> {
    return firstValueFrom(this.api.stackPreviewsControllerPlan(projectId, id, request));
  }

  /** Replaces every setting: what the request leaves out is off. */
  save({ projectId, id }: Placed, request: PreviewsRequest): Promise<SavedPreviews> {
    return firstValueFrom(this.api.stackPreviewsControllerSet(projectId, id, request));
  }

  /** What it would mean, for an administrator to read before deciding. */
  planForks({ projectId, id }: Placed, request: SetForkPreviewsDto): Promise<ForksPlan> {
    return firstValueFrom(this.api.stackForkPreviewsControllerPlan(projectId, id, request));
  }

  allowForks({ projectId, id }: Placed, request: SetForkPreviewsDto): Promise<SavedForks> {
    return firstValueFrom(this.api.stackForkPreviewsControllerSet(projectId, id, request));
  }

  stopForks(
    { projectId, id }: Placed,
    delivery: SetForkPreviewsDto['delivery'],
  ): Promise<SavedForks> {
    return firstValueFrom(this.api.stackForkPreviewsControllerUnset(projectId, id, delivery));
  }

  ask({ projectId, id }: Placed, request: AskPreviewDto): Promise<PullRequest> {
    return firstValueFrom(this.api.stackPreviewsControllerAsk(projectId, id, request));
  }
}
