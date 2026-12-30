import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApplicationsService } from '../../core/api/api/applications.service';
import { NotificationService } from '../../core/services/notification.service';
import { ApplicationService } from './application.service';
import { AppRuntimeWebSocketService } from './app-runtime-websocket.service';
import { ClusterService } from './cluster.service';
import { testApp } from '../stacks/testing/stack-fixture';

describe('the list of applications and saved stacks', () => {
  let grouped: jasmine.Spy;
  let service: ApplicationService;
  const web = testApp('web');
  const photos = testApp('photos', { catalogInstallId: 'i1' });
  const install = {
    id: 'i1',
    type: 'composed',
    name: 'Photos',
    catalogInstallId: 'i1',
    clusterId: 'c1',
    createdAt: web.createdAt,
    components: [photos],
  };
  const single = { id: 'web', type: 'standalone', name: 'web', clusterId: 'c1', components: [web] };

  beforeEach(() => {
    grouped = jasmine.createSpy('grouped');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        {
          provide: ApplicationsService,
          useValue: { applicationsControllerListGroupedByCluster: grouped },
        },
        {
          provide: ClusterService,
          useValue: { clusters: signal([{ id: 'c1' }]), loadClusters: () => Promise.resolve() },
        },
        { provide: AppRuntimeWebSocketService, useValue: { registerAppName: () => undefined } },
        { provide: NotificationService, useValue: { add: () => undefined } },
      ],
    });
    service = TestBed.inject(ApplicationService);
  });

  it('is the one of always with an API that knows no stack', async () => {
    grouped.and.returnValue(of([install, single]));
    await service.loadApplications();
    expect(service.listedGroups()).toEqual(service.applicationGroups());
    expect(
      service
        .listedGroups()
        .map((g) => g.name)
        .sort(),
    ).toEqual(['Photos', 'web']);
    expect(grouped.calls.allArgs().every(([, , stacks]) => stacks === true)).toBeTrue();
  });

  it('shows the stack once and keeps the install under its own name', async () => {
    const stack = { stackId: 's1', name: 'Shop', clusterId: 'c1', createdAt: web.createdAt };
    grouped.and.callFake((_id: string, _refresh: boolean, stacks?: boolean) =>
      of(stacks ? [{ ...stack, components: [web, photos] }] : [install, single]),
    );
    await service.loadApplications();
    const [shop, ...others] = service.listedGroups();
    expect(others).toEqual([]);
    expect(shop.stackId).toBe('s1');
    expect(shop.units?.map((u) => u.name).sort()).toEqual(['Photos', 'web']);
    expect(
      service
        .applicationGroups()
        .map((g) => g.name)
        .sort(),
    ).toEqual(['Photos', 'web']);
  });

  describe('when the installs of a stack cannot be read', () => {
    const photosDb = testApp('photos-db', { catalogInstallId: 'i1' });
    const stack = {
      stackId: 's1',
      name: 'Shop',
      clusterId: 'c1',
      createdAt: web.createdAt,
      components: [web, photos, photosDb],
    };
    let fails = true;
    const answer = (_id: string, _refresh: boolean, stacks?: boolean) => {
      if (stacks) return of([stack]);
      return fails
        ? throwError(() => new Error('500'))
        : of([{ ...install, components: [photos, photosDb] }, single]);
    };
    const settled = () => new Promise((resolve) => setTimeout(resolve));
    const groups = () => service.applicationGroups().map((g) => [g.name, g.components.length]);

    it('keeps the name each install had', async () => {
      fails = false;
      grouped.and.callFake(answer);
      await service.loadApplications();
      await settled();
      fails = true;
      await service.loadApplications();
      await settled();
      expect(groups()).toContain(['Photos', 2]);
      expect(groups()).toHaveSize(2);
    });

    it('never splits an install it has not seen before', async () => {
      fails = true;
      grouped.and.callFake(answer);
      await service.loadApplications();
      await settled();
      expect(groups()).toContain(['photos', 2]);
      expect(service.listedGroups().map((g) => g.name)).toEqual(['Shop']);
      expect(service.errorMessage()).toBeNull();
    });
  });
});
