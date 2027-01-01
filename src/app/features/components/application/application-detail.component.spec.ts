import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { CurrentSurfaceService } from '../../../core/services/current-surface.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AppHealthChecksService } from '../../service/app-health-checks.service';
import { AppRuntimeWebSocketService } from '../../service/app-runtime-websocket.service';
import { AppRuntimeService } from '../../service/app-runtime.service';
import { ApplicationMonitoringService } from '../../service/application-monitoring.service';
import { ApplicationSnapshotsService } from '../../service/application-snapshots.service';
import { ApplicationService } from '../../service/application.service';
import { CrashDiagnosesService } from '../../service/crash-diagnoses.service';
import { ApplicationDetailComponent } from './application-detail.component';
import { NotifyChoicesService } from '../../../core/services/notify-choices.service';

describe('the head of an application', () => {
  const app = { id: 'a1', name: 'orders-db', status: 'running', category: 'user', replicas: 1 };
  const refused = signal<string | null>(null);
  const guest = signal(false);
  const restart = jasmine.createSpy('restart').and.resolveTo(true);
  const snapshot = {
    paramMap: convertToParamMap({}),
    queryParamMap: convertToParamMap({}),
    firstChild: null,
  };

  beforeEach(() => {
    guest.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot, paramMap: NEVER } },
        { provide: NotifyChoicesService, useValue: { available: () => false } },
        {
          provide: ApplicationService,
          useValue: {
            selectedApplication: signal(app),
            loading: signal(false),
            applicationGroups: signal([]),
            clearSelectedApplication: () => undefined,
          },
        },
        {
          provide: ApplicationMonitoringService,
          useValue: { statusMetrics: signal(null), stopPolling: () => undefined },
        },
        {
          provide: AppRuntimeService,
          useValue: { runtime: signal(null), savingRestart: signal(false), restart },
        },
        {
          provide: ApplicationSnapshotsService,
          useValue: { startRefused: (id: string) => (id === 'a1' ? refused() : null) },
        },
        { provide: AppHealthChecksService, useValue: { checks: signal(null) } },
        {
          provide: CrashDiagnosesService,
          useValue: { unresolvedRecent: signal([]), clear: () => undefined },
        },
        { provide: AppRuntimeWebSocketService, useValue: {} },
        { provide: SandboxService, useValue: { visitor: signal(false), guest } },
        { provide: ToastService, useValue: { showInfo: () => undefined } },
        { provide: CurrentSurfaceService, useValue: { set: () => undefined } },
      ],
    });
  });

  it('leads to its models, except for who is only trying Flui', () => {
    const fixture = TestBed.createComponent(ApplicationDetailComponent);
    fixture.detectChanges();
    const routes = () => fixture.componentInstance.tabs().map((tab) => tab.route);
    expect(routes()).toContain('models');
    guest.set(true);
    expect(routes()).not.toContain('models');
    expect(routes()).toContain('gateway');
  });

  it('offers no restart while its database may be without its data, says why, and not that it runs', () => {
    const fixture = TestBed.createComponent(ApplicationDetailComponent);
    fixture.detectChanges();
    const head = () =>
      (fixture.nativeElement as HTMLElement).querySelector('fl-page-header')!.textContent;
    expect(head()).toContain('Running');
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="app-restart"]',
    )!;
    expect(button.disabled).toBeFalse();
    refused.set('It may be without its data.');
    fixture.detectChanges();
    expect(button.disabled).toBeTrue();
    expect(head()).not.toContain('Running');
    expect(button.title).toBe('It may be without its data.');
    button.click();
    expect(restart).not.toHaveBeenCalled();
    refused.set(null);
    fixture.detectChanges();
    expect(head()).toContain('Running');
    button.click();
    expect(restart).toHaveBeenCalledOnceWith('a1');
  });
});
