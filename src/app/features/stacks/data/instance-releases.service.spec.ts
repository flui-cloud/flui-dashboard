import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { testInstance } from '../testing/copy-fixture';
import { testStack } from '../testing/stack-fixture';
import { releaseHeld } from './instance-release';
import { InstanceReleasesService } from './instance-releases.service';
import { StacksService } from './stacks.service';

const version = (digest: string | null) => ({ revisionNumber: 3, digest, commitSha: null });

describe('what an instance can release', () => {
  let service: InstanceReleasesService;
  let promote: jasmine.Spy;
  const DIGESTS: Record<string, [string | null, string | null]> = {
    api: ['sha256:new', 'sha256:old'],
    web: [null, null],
    db: ['sha256:same', 'sha256:same'],
  };

  beforeEach(() => {
    promote = jasmine.createSpy('promote').and.returnValue(of({}));
    TestBed.configureTestingModule({
      providers: [
        { provide: StacksService, useValue: { read: async () => testStack() } },
        {
          provide: ApplicationsService,
          useValue: {
            applicationPromotionControllerPreview: (to: string, from: string) =>
              of({
                from: { id: from, version: version(DIGESTS[to][0]) },
                to: { id: to, version: version(DIGESTS[to][1]) },
                confirmation: to === 'api' ? { code: 'X', message: 'Y' } : null,
              }),
            applicationPromotionControllerPromote: promote,
          },
        },
      ],
    });
    service = TestBed.inject(InstanceReleasesService);
  });

  it('is what differs, with what cannot be compared or has nowhere to go apart', async () => {
    const found = await service.find(
      testInstance({
        components: ['api', 'web', 'db', 'extra'].map((name) => ({
          applicationId: `new-${name}`,
          name,
          status: 'running',
        })),
      }),
    );
    expect(found.releases.map(({ component }) => component)).toEqual(['api']);
    expect(found.unknown).toEqual(['web']);
    expect(found.nowhere).toEqual(['extra']);
    await service.release(found.releases[0]);
    expect(promote).toHaveBeenCalledOnceWith('api', 'new-api', {
      revisionNumber: 3,
      digest: 'sha256:new',
      acceptUnknownBuildValues: true,
    });
  });

  it('is nothing for a pull request, a stack that is gone or before it is ready', () => {
    const made = { component: 'web', ref: '1', digest: null, commit: null };
    const ofPullRequest = { ...made, from: 'pull_request' as const };
    const ofBranch = { ...made, from: 'branch' as const };
    expect(releaseHeld(testInstance({ versions: [ofPullRequest] }))).toContain('pull request');
    expect(releaseHeld(testInstance({ versions: [ofPullRequest, ofBranch] }))).toBeNull();
    expect(releaseHeld(testInstance({ stackId: null }))).toContain('gone');
    expect(releaseHeld(testInstance({ state: 'failed' }))).toBe('Once it is ready');
    expect(releaseHeld(testInstance({ state: 'asleep' }))).toBeNull();
  });
});
