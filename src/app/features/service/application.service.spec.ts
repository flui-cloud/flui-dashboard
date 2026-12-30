import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApplicationsService } from '../../core/api/api/applications.service';
import { NotificationService } from '../../core/services/notification.service';
import { ApplicationService } from './application.service';
import { AppRuntimeWebSocketService } from './app-runtime-websocket.service';
import { ClusterService } from './cluster.service';

const group = (id: string) => ({
  type: 'single',
  components: [{ id, name: id, status: 'running' }],
});

describe('the applications of every cluster', () => {
  let service: ApplicationService;
  let read: jasmine.Spy;
  const names = () =>
    service
      .applications()
      .map((a) => a.id)
      .sort();

  beforeEach(() => {
    read = jasmine
      .createSpy('read')
      .and.callFake((cluster: string) => of([group(`app-${cluster}`)]));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ApplicationsService,
          useValue: { applicationsControllerListGroupedByCluster: read },
        },
        provideHttpClient(),
        {
          provide: AppRuntimeWebSocketService,
          useValue: { registerAppName: () => undefined },
        },
        { provide: NotificationService, useValue: {} },
        { provide: ClusterService, useValue: { clusters: signal([{ id: 'c1' }, { id: 'c2' }]) } },
      ],
    });
    service = TestBed.inject(ApplicationService);
  });

  const failSecond = (status: number) =>
    read.and.callFake((cluster: string) =>
      cluster === 'c2' ? throwError(() => ({ status })) : of([group('app-c1')]),
    );

  it('keeps those of a cluster that does not answer, and says it did not', async () => {
    await service.loadApplications(true);
    expect(names()).toEqual(['app-c1', 'app-c2']);
    expect(service.unanswered()).toBe(0);
    failSecond(503);
    await service.loadApplications(true);
    expect(names()).toEqual(['app-c1', 'app-c2']);
    expect(service.unanswered()).toBe(1);
  });

  it('drops those of a cluster that is gone', async () => {
    await service.loadApplications(true);
    failSecond(404);
    await service.loadApplications(true);
    expect(names()).toEqual(['app-c1']);
    expect(service.unanswered()).toBe(0);
    expect(service.refused()).toBeFalse();
  });

  it('says when a cluster would not tell this person what it runs', async () => {
    failSecond(403);
    await service.loadApplications(true);
    expect(service.refused()).toBeTrue();
    expect(service.unanswered()).toBe(0);
    read.and.returnValue(of([]));
    await service.loadApplications(true);
    expect(service.refused()).toBeFalse();
  });
});
