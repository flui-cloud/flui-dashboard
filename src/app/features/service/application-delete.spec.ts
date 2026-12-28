import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApplicationsService } from '../../core/api/api/applications.service';
import { NotificationService } from '../../core/services/notification.service';
import { shownServices } from '../model/removal-preview';
import { testApp } from '../stacks/testing/stack-fixture';
import { AppRuntimeWebSocketService } from './app-runtime-websocket.service';
import { ApplicationService, RemovalPreview } from './application.service';
import { ClusterService } from './cluster.service';

describe('asking for an application to be removed', () => {
  let remove: jasmine.Spy;
  let service: ApplicationService;

  beforeEach(async () => {
    remove = jasmine.createSpy('remove').and.returnValue(of({}));
    const web = testApp('web');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        {
          provide: ApplicationsService,
          useValue: {
            applicationsControllerListGroupedByCluster: () =>
              of([{ id: 'web', type: 'standalone', clusterId: 'c1', components: [web] }]),
            applicationsControllerDelete: remove,
          },
        },
        {
          provide: ClusterService,
          useValue: { clusters: signal([{ id: 'c1' }]), loadClusters: () => Promise.resolve() },
        },
        {
          provide: AppRuntimeWebSocketService,
          useValue: {
            registerAppName: () => undefined,
            subscribeToOperationEvents: () => undefined,
          },
        },
        { provide: NotificationService, useValue: { add: () => undefined } },
      ],
    });
    service = TestBed.inject(ApplicationService);
    await service.loadApplications();
  });

  it('passes on the databases the person was shown', async () => {
    await service.deleteApplication('web', 'inst-1,inst-2');
    expect(remove).toHaveBeenCalledOnceWith('web', undefined, 'inst-1,inst-2');
    expect(service.applications()[0].status).toBe('deleting');
  });

  it('tells what the API took and what it left, with the reason', async () => {
    const reason = '"cache" (redis) stays, because reports uses it too.';
    remove.and.returnValue(
      of({
        servicesRemoved: [{ name: 'orders', block: 'postgresql' }],
        servicesKept: [{ name: 'cache', block: 'redis', reason }],
      }),
    );
    expect(await service.deleteApplication('web', 'inst-1')).toEqual({
      removed: ['orders (postgresql)'],
      kept: [reason],
    });
    remove.and.returnValue(of({}));
    expect(await service.deleteApplication('web')).toEqual({ removed: [], kept: [] });
  });

  it('gives the application its status back when the API refuses', async () => {
    remove.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    spyOn(console, 'error');
    await expectAsync(service.deleteApplication('web')).toBeRejected();
    expect(service.applications()[0].status).toBe('running');
  });

  it('tells "none were shown" from "none could be shown"', () => {
    const preview = (over: object) => over as RemovalPreview;
    const offer = [{ installId: 'a' }, { installId: null }, { installId: 'b' }];
    expect(shownServices(preview({ snapshotOffer: offer }))).toBeUndefined();
    expect(shownServices(preview({ snapshotOffer: [], keptNote: null }))).toBe('');
    expect(shownServices(preview({ snapshotOffer: offer, keptNote: null }))).toBe('a,b');
  });
});
