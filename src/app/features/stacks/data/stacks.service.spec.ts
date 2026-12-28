import { provideHttpClient } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { StacksService as StacksApi } from '../../../core/api/api/stacks.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ApplicationService } from '../../service/application.service';
import { ProjectsService } from '../../service/projects.service';
import { testApp, testStack } from '../testing/stack-fixture';
import { StackAccess } from './stack-access';
import { StacksService } from './stacks.service';

const refused = (status: number, message: string) =>
  throwError(() => new HttpErrorResponse({ status, error: { message } }));

describe('reaching the stacks of an installation', () => {
  let api: { stacksControllerGet: jasmine.Spy; stacksControllerList: jasmine.Spy };
  const allowed = signal(true);
  const guest = signal(false);
  const applications = signal([testApp('api')]);

  beforeEach(() => {
    allowed.set(true);
    guest.set(false);
    applications.set([testApp('api')]);
    api = {
      stacksControllerGet: jasmine.createSpy('get').and.returnValue(of(testStack())),
      stacksControllerList: jasmine.createSpy('list').and.returnValue(of([])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        { provide: StacksApi, useValue: api },
        { provide: ProjectsService, useValue: { projects: signal([{ id: 'p1' }, { id: 'p2' }]) } },
        { provide: ApplicationService, useValue: { applications } },
        { provide: PermissionService, useValue: { can: () => allowed() } },
        { provide: SandboxService, useValue: { inSandbox: guest } },
      ],
    });
  });

  it('looks in the other projects when the address does not say which', async () => {
    api.stacksControllerGet.and.callFake((project: string) =>
      project === 'p2' ? of(testStack({ projectId: 'p2' })) : refused(404, 'Stack not found'),
    );
    const stack = await TestBed.inject(StacksService).read('s1', null);
    expect(stack.projectId).toBe('p2');
  });

  it('looks further when the address names a project the person no longer reaches', async () => {
    api.stacksControllerGet.and.callFake((project: string) =>
      project === 'p2'
        ? of(testStack({ projectId: 'p2' }))
        : refused(403, 'Not allowed in this project'),
    );
    const stack = await TestBed.inject(StacksService).read('s1', 'p1');
    expect(stack.projectId).toBe('p2');
  });

  it('says it is refused when no other project has it', async () => {
    api.stacksControllerGet.and.callFake((project: string) =>
      project === 'p1' ? refused(403, 'Not allowed') : refused(404, 'Stack not found'),
    );
    await expectAsync(TestBed.inject(StacksService).read('s1', 'p1')).toBeRejectedWith(
      jasmine.objectContaining({ status: 403 }),
    );
  });

  it('stops at once with an API that has no stacks', async () => {
    api.stacksControllerGet.and.returnValue(refused(404, 'Cannot GET /api/v1/x'));
    await expectAsync(TestBed.inject(StacksService).read('s1', null)).toBeRejected();
    expect(api.stacksControllerGet).toHaveBeenCalledTimes(1);
  });

  async function mayCreate(): Promise<boolean> {
    const access = TestBed.inject(StackAccess);
    TestBed.tick();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve));
    return access.mayCreate();
  }

  it('offers a new stack once the API has answered about stacks', async () => {
    expect(await mayCreate()).toBeTrue();
  });

  it('offers none with an older API', async () => {
    api.stacksControllerList.and.returnValue(refused(404, 'Cannot GET /api/v1/projects/p1/stacks'));
    expect(await mayCreate()).toBeFalse();
  });

  it('asks nothing for someone who may not change applications, or a guest', async () => {
    allowed.set(false);
    expect(await mayCreate()).toBeFalse();
    allowed.set(true);
    guest.set(true);
    expect(await mayCreate()).toBeFalse();
    expect(api.stacksControllerList).not.toHaveBeenCalled();
  });

  it('lets a stack change only when all of it is visible and none of it is read-only', () => {
    const access = TestBed.inject(StackAccess);
    expect(access.mayChange(testStack())).toBeTrue();
    expect(access.mayChange(testStack({ partial: true }))).toBeFalse();
    expect(access.mayChange(testStack({ saved: false }))).toBeFalse();
    applications.set([testApp('api', { access: { tabs: [], readOnly: true } } as never)]);
    expect(access.mayChange(testStack())).toBeFalse();
  });
});
