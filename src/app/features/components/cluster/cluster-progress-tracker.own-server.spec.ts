import { ComponentFixture, TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { OperationTrackerService } from '../../../shared/services/operation-tracker.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ClusterService } from '../../service/cluster.service';
import { InstallLogService } from '../../service/install-log.service';
import { OwnServerClusterService } from '../../service/own-server-cluster.service';
import { ClusterStatus, OperationStatus, ProviderType } from '../../model/cluster.models';
import { ClusterProgressTrackerComponent } from './cluster-progress-tracker.component';

describe('ClusterProgressTrackerComponent for a cluster on a server the person owns', () => {
  let fixture: ComponentFixture<ClusterProgressTrackerComponent>;
  const operation = signal<OperationStatus | null>(null);
  const page = () => fixture.nativeElement as HTMLElement;

  const creating = (metadata: Record<string, unknown> = {}): OperationStatus => ({
    id: 'op-1',
    operationType: 'create_cluster',
    status: 'IN_PROGRESS',
    resourceType: 'cluster',
    resourceName: 'edge',
    resourceId: 'c-new',
    provider: 'byos',
    progress: 5,
    currentStep: 'create_master',
    currentStepIndex: 0,
    totalSteps: 4,
    currentStepProgress: 10,
    metadata: { clusterConfig: { metadata: { byos: { host: '203.0.113.10' } } }, ...metadata },
  });

  beforeEach(() => {
    operation.set(creating());
    TestBed.configureTestingModule({
      imports: [ClusterProgressTrackerComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ operationId: 'op-1' }) } },
        },
        {
          provide: OperationTrackerService,
          useValue: {
            operation,
            steps: signal([]),
            stepIndex: signal(0),
            stepsTotal: signal(4),
            serverStep: signal(null),
            isOperationFailed: computed(() => operation()?.status === 'FAILED'),
            isOperationCompleted: computed(() => operation()?.status === 'COMPLETED'),
            getOverallProgress: () => 5,
            resetState: () => undefined,
            trackOperation: () => Promise.resolve(),
          },
        },
        {
          provide: ClusterService,
          useValue: {
            cluster: signal({
              id: 'c-old',
              name: 'previously-viewed',
              status: ClusterStatus.ACTIVE,
              provider: ProviderType.HETZNER,
              region: 'fsn1',
            }),
            installLog: signal(''),
            trackOperation: () => Promise.resolve(),
            getProviderDisplayName: (p?: string) =>
              p === 'byos' ? 'Your own server' : 'Hetzner Cloud',
          },
        },
        { provide: InstallLogService, useValue: {} },
        { provide: OwnServerClusterService, useValue: { installCommand: jasmine.createSpy() } },
        { provide: ToastService, useValue: { showError: jasmine.createSpy() } },
      ],
    });
    fixture = TestBed.createComponent(ClusterProgressTrackerComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('offers the install command for the server it names', () => {
    expect(page().querySelector('[data-testid="own-server-install-command"]')).not.toBeNull();
    expect(page().textContent).toContain('203.0.113.10');
    expect(page().textContent).toContain('Your own server');
  });

  it('says it waits for the person, and until when', () => {
    operation.set(
      creating({ awaitingInstallCommand: true, installCommandDeadline: '2026-12-12T12:22:00Z' }),
    );
    fixture.detectChanges();

    expect(page().textContent).toContain('Waiting for the install command on 203.0.113.10.');
    expect(page().querySelector('[data-testid="own-server-wait"]')?.textContent).toContain('until');
  });

  it('names the cluster being created, not the one the dashboard read last', () => {
    expect(page().textContent).toContain('Creating edge');
    expect(page().textContent).not.toContain('previously-viewed');
    expect(page().textContent).not.toContain('fsn1');
  });

  it('says the server is installing once it has fetched the command', () => {
    operation.set(creating({ awaitingInstallCommand: false }));
    fixture.detectChanges();

    expect(page().querySelector('[data-testid="own-server-installing"]')).not.toBeNull();
    expect(page().querySelector('[data-testid="own-server-steps"]')).toBeNull();
    expect(page().textContent).toContain('Installing on 203.0.113.10.');
  });

  it('offers nothing for a cluster Flui buys', () => {
    operation.set({ ...creating(), provider: 'hetzner' });
    fixture.detectChanges();

    expect(page().querySelector('[data-testid="own-server-install-command"]')).toBeNull();
    expect(page().textContent).toContain('Setting up the cluster on Hetzner Cloud.');
  });
});
