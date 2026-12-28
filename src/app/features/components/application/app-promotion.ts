import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationResponseDto } from '../../../core/api/model/applicationResponseDto';
import { PromotionVersionDto } from '../../../core/api/model/promotionVersionDto';
import { shortCommit, shortImageId } from '../../model/image-ref';

type Candidate = Pick<
  ApplicationResponseDto,
  | 'id'
  | 'name'
  | 'category'
  | 'sourceType'
  | 'sourceConfig'
  | 'projectId'
  | 'catalogInstallId'
  | 'stackInstanceId'
>;

const { GitBuild, DockerImage } = ApplicationResponseDto.SourceTypeEnum;
const OF_AN_IMAGE = new Set<string>([GitBuild, DockerImage]);

/** Whether versions of it can go to another application at all. The API has the last word on each one. */
export function promotable(app: Candidate | null | undefined): boolean {
  return (
    !!app &&
    app.category === ApplicationResponseDto.CategoryEnum.User &&
    OF_AN_IMAGE.has(app.sourceType) &&
    !app.catalogInstallId &&
    !app.stackInstanceId
  );
}

const repositoryOf = (app: Candidate) =>
  (app.sourceConfig as { repositoryId?: string } | null | undefined)?.repositoryId;

/** The applications a version of this one could go to, those built from the same repository first. */
export function destinationsOf<T extends Candidate>(source: T, all: readonly T[]): T[] {
  const same = repositoryOf(source);
  const rank = (app: T) => (same && repositoryOf(app) === same ? 0 : 1);
  return all
    .filter(
      (app) => app.id !== source.id && promotable(app) && app.sourceType === source.sourceType,
    )
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export function versionWords(version: PromotionVersionDto | null): string {
  if (!version) return 'Nothing yet';
  const parts = [
    version.revisionNumber === null ? '' : `Revision #${version.revisionNumber}`,
    version.commitSha ? `commit ${shortCommit(version.commitSha)}` : '',
    version.digest ? `image ${shortImageId(version.digest)}` : '',
  ].filter(Boolean);
  return parts.join(' · ') || 'Not known';
}

/** Another image or another release came in between: what is on screen has to be looked at again. */
const OVERTAKEN = new Set(['VERSION_CHANGED', 'NEWER_RELEASE', 'BUILD_VALUES_UNKNOWN']);

export function isOvertaken(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 409) return false;
  return OVERTAKEN.has((error.error as { code?: string } | null)?.code ?? '');
}

export function overtakenText(error: unknown): string {
  const message = promotionErrorText(error);
  return /\bagain\b/.test(message) ? message : `${message} Look at what follows before you go on.`;
}

export function promotionErrorText(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return 'Something went wrong. Try again.';
  if (error.status === 0) return 'Flui could not be reached. Check the connection and try again.';
  const said = (error.error as { message?: unknown } | null)?.message;
  const message = typeof said === 'string' ? said.trim() : '';
  if (error.status === 404) {
    return message.startsWith('Cannot ')
      ? 'This Flui installation cannot promote versions yet. Update Flui to use this.'
      : 'One of the two applications is no longer there. Reload the page.';
  }
  if (error.status === 403 && (!message || /\b\w+:\w+\b/.test(message))) {
    return 'You need to be able to release both applications.';
  }
  return message || 'Something went wrong on the server. Try again in a moment.';
}
