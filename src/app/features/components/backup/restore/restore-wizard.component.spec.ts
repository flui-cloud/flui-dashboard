import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { ConfirmService } from '../../../../ui/overlays/confirm';
import { BackupService } from '../../../service/backup.service';
import { ClusterService } from '../../../service/cluster.service';
import { RestoreWizardComponent } from './restore-wizard.component';

describe('restoring a backup into a new database', () => {
  const JOB = {
    artifact: {
      id: 'b1',
      manifestSummary: {
        kind: 'last-backup',
        lastBackup: { code: 'a1b2c3', stack: 'Shop', component: 'db' },
      },
    },
  };
  let restoreDatabase: jasmine.Spy;
  let confirm: jasmine.Spy;

  async function restore(trusted: boolean, job = 'j1'): Promise<RestoreWizardComponent> {
    restoreDatabase = jasmine
      .createSpy('restoreDatabase')
      .and.returnValues(
        Promise.resolve('from-temporary-instance'),
        Promise.resolve({ restore: { id: 'r1' }, operationId: null }),
      );
    confirm = jasmine
      .createSpy('confirm')
      .and.returnValues(Promise.resolve(true), Promise.resolve(trusted));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: BackupService,
          useValue: {
            restoreDatabase,
            getJob: async (id: string) => (id === 'j1' ? JOB : null),
            loadDestinations: async () => undefined,
            destinations: signal([]),
            error: signal(null),
          },
        },
        {
          provide: ClusterService,
          useValue: { clusters: signal([]), loadClusters: async () => undefined },
        },
        { provide: ConfirmService, useValue: { confirm } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({ artifact: 'b1', kind: 'database', job }),
            },
          },
        },
      ],
    });
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(RestoreWizardComponent);
    fixture.detectChanges();
    fixture.componentInstance.dbName.set('orders');
    await fixture.componentInstance.onSubmitDatabase();
    return fixture.componentInstance;
  }

  it('says that a temporary instance wrote it, and goes on after a second yes', async () => {
    await restore(true);
    const { body } = confirm.calls.mostRecent().args[0];
    expect(body).toContain('last backup of db in the temporary instance a1b2c3 of Shop.');
    expect(body).toContain('Restore it only if you trust that code.');
    expect(restoreDatabase.calls.allArgs()).toEqual([
      ['b1', { name: 'orders' }],
      ['b1', { name: 'orders', fromTemporaryInstance: true }],
    ]);
  });

  it('asks too when it is not known which instance that was', async () => {
    await restore(true, '');
    expect(confirm.calls.mostRecent().args[0].body).toContain('of a temporary instance.');
  });

  it('restores nothing, without an error, when that is not wanted', async () => {
    const wizard = await restore(false);
    expect(restoreDatabase).toHaveBeenCalledTimes(1);
    expect(wizard.submitting()).toBeFalse();
    expect(wizard.submitError()).toBeNull();
  });

  it('goes on without the memory it may need only when asked to', async () => {
    const wizard = await restore(true);
    restoreDatabase.calls.reset();
    restoreDatabase.and.resolveTo({ restore: { id: 'r2' }, operationId: null });
    confirm.and.resolveTo(true);
    wizard.force.set(true);
    await wizard.onSubmitDatabase();
    expect(restoreDatabase.calls.allArgs()).toEqual([['b1', { name: 'orders', force: true }]]);
  });
});
