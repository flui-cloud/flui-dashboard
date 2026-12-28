import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { PromotionPreviewDto } from '../../../core/api/model/promotionPreviewDto';
import type { InstanceDetail } from './copies.service';
import { StacksService } from './stacks.service';

export type ReleasePreview = PromotionPreviewDto;

/** One component of the instance that is another version than its permanent application runs. */
export interface ComponentRelease {
  readonly component: string;
  readonly preview: ReleasePreview;
}

export interface FoundReleases {
  readonly stack: string;
  readonly releases: readonly ComponentRelease[];
  /** In the instance, with no application of the stack to go to, or none this person sees. */
  readonly nowhere: readonly string[];
  /** Their exact image is not on record, so nothing says that they are another version. */
  readonly unknown: readonly string[];
}

/** Takes the versions tried in a temporary instance to the permanent applications, image by image. */
@Injectable({ providedIn: 'root' })
export class InstanceReleasesService {
  private readonly api = inject(ApplicationsService);
  private readonly stacks = inject(StacksService);

  async find({ stackId, projectId, components }: InstanceDetail): Promise<FoundReleases> {
    const stack = await this.stacks.read(stackId!, projectId);
    const permanent = stack.components.flatMap((c) => c.applications);
    const pairs = components.map(({ name, applicationId }) => ({
      component: name,
      from: applicationId,
      to: permanent.find((app) => app.componentName === name)?.id,
    }));
    const found = await Promise.all(
      pairs.map(async ({ component, from, to }) =>
        to
          ? {
              component,
              preview: await firstValueFrom(
                this.api.applicationPromotionControllerPreview(to, from),
              ),
            }
          : null,
      ),
    );
    const all = found.filter((release) => release !== null);
    return {
      stack: stack.name,
      releases: all.filter(differs),
      unknown: all
        .filter(({ preview }) => !preview.from.version?.digest)
        .map(({ component }) => component),
      nowhere: pairs.filter(({ to }) => !to).map(({ component }) => component),
    };
  }

  /** The digest keeps it to the image that was on screen. */
  async release({ preview: { from, to, confirmation } }: ComponentRelease): Promise<void> {
    await firstValueFrom(
      this.api.applicationPromotionControllerPromote(to.id, from.id, {
        ...(from.version?.revisionNumber ? { revisionNumber: from.version.revisionNumber } : {}),
        ...(from.version?.digest ? { digest: from.version.digest } : {}),
        ...(confirmation ? { acceptUnknownBuildValues: true } : {}),
      }),
    );
  }
}

const differs = ({ preview: { from, to } }: ComponentRelease): boolean =>
  !!from.version?.digest && from.version.digest !== to.version?.digest;
