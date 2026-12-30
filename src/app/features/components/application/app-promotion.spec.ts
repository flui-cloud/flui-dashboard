import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationResponseDto } from '../../../core/api/model/applicationResponseDto';
import {
  destinationsOf,
  isOvertaken,
  overtakenText,
  promotable,
  promotionErrorText,
  versionWords,
} from './app-promotion';

const app = (id: string, over: Partial<ApplicationResponseDto> = {}) =>
  ({
    id,
    name: id,
    category: 'user',
    sourceType: 'git_build',
    sourceConfig: { repositoryId: 'r1' },
    ...over,
  }) as ApplicationResponseDto;
const refusal = (status: number, code: string, message: string) =>
  new HttpErrorResponse({ status, error: { code, message } });

describe('promoting a version', () => {
  it('is not for what Flui, the catalog or a temporary instance runs', () => {
    expect(promotable(app('a'))).toBeTrue();
    expect(promotable(app('a', { category: 'system' }))).toBeFalse();
    expect(promotable(app('a', { catalogInstallId: 'i' }))).toBeFalse();
    expect(promotable(app('a', { stackInstanceId: 'i' }))).toBeFalse();
    expect(promotable(null)).toBeFalse();
  });

  it('offers the applications of the same kind, those of the same repository first', () => {
    const all = [
      app('staging'),
      app('another', { sourceConfig: { repositoryId: 'r2' } }),
      app('production'),
      app('image', { sourceType: 'docker_image' }),
    ];
    expect(destinationsOf(all[0], all).map((a) => a.id)).toEqual(['production', 'another']);
  });

  it('names a version by what is known of it', () => {
    expect(
      versionWords({
        revisionNumber: 7,
        commitSha: 'c'.repeat(40),
        digest: `sha256:${'a'.repeat(64)}`,
      }),
    ).toBe('Revision #7 · commit ccccccc · image aaaaaaaaaaaa');
    expect(versionWords(null)).toBe('Nothing yet');
  });

  it('tells what came first from what is refused', () => {
    expect(isOvertaken(refusal(409, 'NEWER_RELEASE', 'x'))).toBeTrue();
    expect(isOvertaken(refusal(409, 'VERSION_CHANGED', 'x'))).toBeTrue();
    expect(isOvertaken(refusal(409, 'DIFFERENT_PORT', 'x'))).toBeFalse();
    expect(overtakenText(refusal(409, 'NEWER_RELEASE', 'A newer release.'))).toContain(
      'A newer release. Look at',
    );
  });

  it('repeats the reason of the API, and says when it cannot do this at all', () => {
    expect(promotionErrorText(refusal(409, 'DIFFERENT_PORT', 'Another port.'))).toBe(
      'Another port.',
    );
    expect(promotionErrorText(refusal(404, '', 'Cannot GET /x'))).toContain('Update Flui');
    expect(promotionErrorText(refusal(403, '', 'Missing app:deploy'))).toContain(
      'release both applications',
    );
  });
});
