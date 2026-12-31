import { TestBed } from '@angular/core/testing';
import { WritableSignal } from '@angular/core';
import { of } from 'rxjs';
import { InfrastructureOperationsService } from '../../core/api/api/infrastructureOperations.service';
import { OperationStatus } from '../../features/model/cluster.models';
import { OperationTrackerService } from './operation-tracker.service';

describe('OperationTrackerService progress', () => {
  let service: OperationTrackerService;

  const running = (metadata: Record<string, unknown> = {}): OperationStatus => ({
    id: 'op-1',
    operationType: 'create_cluster',
    status: 'IN_PROGRESS',
    progress: 5,
    currentStep: 'create_master',
    currentStepIndex: 1,
    totalSteps: 2,
    currentStepProgress: 10,
    startedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    metadata: {
      estimatedDurationInSeconds: 600,
      operationSteps: [
        { step: 'init', description: 'Init', weight: 10 },
        { step: 'create_master', description: 'Master', weight: 90 },
      ],
      ...metadata,
    },
  });

  const show = (status: OperationStatus) =>
    (
      service as unknown as { operationStatus: WritableSignal<OperationStatus | null> }
    ).operationStatus.set(status);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: InfrastructureOperationsService, useValue: {} }],
    });
    service = TestBed.inject(OperationTrackerService);
  });

  it('times the steps from the server, also when the page opens halfway', async () => {
    const at = { init: '2026-12-31T06:15:10.000Z', create_master: '2026-12-31T06:15:14.000Z' };
    const api = TestBed.inject(InfrastructureOperationsService) as unknown as Record<
      string,
      () => unknown
    >;
    api['infrastructureOperationsControllerGetOperationStatus'] = () =>
      of({ ...running({ stepStartedAt: at }), status: 'FAILED' });

    await service.trackOperation('op-1').catch(() => undefined);

    const [init, master] = service.steps();
    expect(init.startedAt?.toISOString()).toBe(at.init);
    expect(init.completedAt?.toISOString()).toBe(at.create_master);
    expect(master.startedAt?.toISOString()).toBe(at.create_master);
  });

  it('estimates a step from the time it has taken', () => {
    show(running());
    expect(service.getCurrentStepProgress()).toBe(90);
  });

  it('estimates nothing while a person is expected to run the install command', () => {
    show(running({ awaitingInstallCommand: true }));
    expect(service.getCurrentStepProgress()).toBe(10);
  });

  it('keeps to what the API says after that wait, which skews any estimate', () => {
    show({ ...running({ awaitingInstallCommand: false }), currentStepProgress: 30 });
    expect(service.getCurrentStepProgress()).toBe(30);
  });
});
