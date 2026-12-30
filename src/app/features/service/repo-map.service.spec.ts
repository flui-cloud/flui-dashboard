import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { RepositoriesService } from '../../core/api/api/repositories.service';
import { Configuration } from '../../core/api/configuration';
import { RepoMapService } from './repo-map.service';

describe('RepoMapService branches', () => {
  let listBranches: jasmine.Spy;
  let service: RepoMapService;

  beforeEach(() => {
    listBranches = jasmine.createSpy('listBranches');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        { provide: Configuration, useValue: { basePath: '', withCredentials: false } },
        {
          provide: RepositoriesService,
          useValue: { repositoriesControllerListBranches: listBranches },
        },
      ],
    });
    service = TestBed.inject(RepoMapService);
  });

  const fail = (status: number, body: unknown) =>
    listBranches.and.returnValue(
      throwError(() => new HttpErrorResponse({ status, error: body, statusText: 'x' })),
    );

  it('reports an invalid GitHub credential next to the generic error', async () => {
    fail(424, {
      statusCode: 424,
      code: 'GITHUB_TOKEN_INVALID',
      credential: 'github-app',
      message: 'Reconnect the GitHub app.',
    });
    await service.loadBranches('r1');
    expect(service.branches()).toEqual([]);
    expect(service.branchesError()).toBe('Reconnect the GitHub app.');
    expect(service.branchesProblem()).toEqual({
      credential: 'github-app',
      title: 'Reconnect the GitHub App',
      message: 'Reconnect the GitHub app.',
    });
  });

  it('keeps the generic handling for other failures', async () => {
    fail(500, { message: 'boom' });
    await service.loadBranches('r1');
    expect(service.branchesError()).toBe('boom');
    expect(service.branchesProblem()).toBeNull();
  });
});

describe('RepoMapService apply', () => {
  let post: jasmine.Spy;
  let service: RepoMapService;

  beforeEach(() => {
    post = jasmine.createSpy('post').and.returnValue(of({}));
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpClient, useValue: { post } },
        { provide: Configuration, useValue: { basePath: '', withCredentials: false } },
        { provide: RepositoriesService, useValue: {} },
      ],
    });
    service = TestBed.inject(RepoMapService);
  });

  const sent = () => post.calls.mostRecent().args[1];

  it('allows the server that runs Flui only when somebody did', async () => {
    await service.applyMap('r1', 'c1', 'main');
    expect(sent()).toEqual({ clusterId: 'c1', branch: 'main' });
    await service.applyMap('r1', 'c1', 'main', undefined, true);
    expect(sent()).toEqual({ clusterId: 'c1', branch: 'main', allowMasterPlacement: true });
  });

  it('keeps the code of a refusal, with something left behind or not', async () => {
    const refuse = (error: object) =>
      post.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error })));
    refuse({ code: 'NO_WORKER_FOR_DEDICATED_APP', message: 'No.' });
    await service.applyMap('r1', 'c1');
    expect(service.applyRefusal()).toEqual({
      status: 400,
      message: 'No.',
      code: 'NO_WORKER_FOR_DEDICATED_APP',
    });
    refuse({
      code: 'NO_WORKER_FOR_DEDICATED_APP',
      error: 'ApplyLeftApplicationsBehind',
      message: 'Long.',
      markedForReuse: true,
    });
    await service.applyMap('r1', 'c1');
    expect(service.applyRefusal()?.code).toBe('NO_WORKER_FOR_DEDICATED_APP');
    expect(service.applyRefusal()?.stranded?.markedForReuse).toBeTrue();
  });
});
