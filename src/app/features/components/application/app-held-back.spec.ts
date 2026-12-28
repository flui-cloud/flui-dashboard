import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApplicationManagementService } from '../../../core/api/api/applicationManagement.service';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { AppConfigService } from '../../../core/services/app-config.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ToastService } from '../../../shared/services/toast.service';
import type { ScheduledJob } from '../../model/scheduled-job.models';
import { AppRuntimeWebSocketService } from '../../service/app-runtime-websocket.service';
import { AppRuntimeService } from '../../service/app-runtime.service';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { testApp } from '../../stacks/testing/stack-fixture';
import { AppSchedulesTabComponent } from './app-schedules-tab.component';

const message = 'Flui is working on the data here. Until it is over nothing here can be started.';
const BUSY = { code: 'STACK_INSTANCE_BUSY', message };
const busy = () => throwError(() => new HttpErrorResponse({ status: 409, error: BUSY }));

describe('an application held back while Flui works on its data', () => {
  it('says why it is not restarted or scaled, wherever that was asked', async () => {
    const showError = jasmine.createSpy('showError');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        { provide: AppConfigService, useValue: { apiBaseUrl: '' } },
        { provide: ToastService, useValue: { showError } },
        { provide: AppRuntimeWebSocketService, useValue: {} },
        {
          provide: ApplicationManagementService,
          useValue: {
            appManagementControllerRestartDeployment: busy,
            appManagementControllerUpdateReplicas: busy,
          },
        },
      ],
    });
    const runtime = TestBed.inject(AppRuntimeService);
    expect(await runtime.restart('a1')).toBeFalse();
    expect(await runtime.updateReplicas('a1', { replicas: 2 })).toBeFalse();
    expect(showError.calls.allArgs()).toEqual([
      [{ title: 'Not restarted', message }],
      [{ title: 'Replicas not changed', message }],
    ]);
  });

  it('is not shown as failed for a release that was refused', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        {
          provide: ApplicationsService,
          useValue: {
            applicationsControllerListGroupedByCluster: () =>
              of([
                { id: 'web', type: 'standalone', clusterId: 'c1', components: [testApp('web')] },
              ]),
            applicationsControllerDeploy: busy,
          },
        },
        {
          provide: ClusterService,
          useValue: { clusters: signal([{ id: 'c1' }]), loadClusters: async () => undefined },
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
    const service = TestBed.inject(ApplicationService);
    await service.loadApplications();
    const before = service.applications()[0].status;
    await expectAsync(service.deploy('web')).toBeRejected();
    expect(service.applications()[0].status).toBe(before);
  });

  it('says it in the dialog of a scheduled job, not behind it', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: '' } },
        {
          provide: ApplicationService,
          useValue: { selectedApplication: signal({ id: 'a1' }) },
        },
      ],
    });
    spyOn(console, 'error');
    const fixture = TestBed.createComponent(AppSchedulesTabComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/v1/applications/a1/schedules').flush([]);
    await fixture.whenStable();
    const tab = fixture.componentInstance;
    const refuse = async (method: string, run: Promise<void>) => {
      http.expectOne((r) => r.method === method).flush(BUSY, { status: 409, statusText: 'x' });
      await run;
      fixture.detectChanges();
    };
    const alerts = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('[role="alert"]')].map(
        (e) => e.textContent,
      );
    tab.openCreate();
    tab.fName.set('nightly');
    tab.fSchedule.set('0 3 * * *');
    tab.fCommand.set('run');
    await refuse('POST', tab.submitCreate());
    expect(alerts()).toEqual([jasmine.stringContaining(message)]);
    expect((fixture.nativeElement as HTMLElement).querySelector('.fl-dialog')).not.toBeNull();
    tab.closeCreate();
    tab.confirmDelete({ name: 'nightly' } as ScheduledJob);
    fixture.detectChanges();
    expect(alerts()).toEqual([]);
    await refuse('DELETE', tab.executeDelete());
    expect(alerts()).toEqual([jasmine.stringContaining(message)]);
  });
});
