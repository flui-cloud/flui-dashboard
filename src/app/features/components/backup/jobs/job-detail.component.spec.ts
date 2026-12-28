import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { ConfirmService } from '../../../../ui/overlays/confirm';
import { BackupArtifact, BackupJob } from '../../../model/backup.models';
import { BackupService } from '../../../service/backup.service';
import { JobDetailComponent } from './job-detail.component';

const LAST = {
  kind: 'last-backup',
  lastBackup: {
    code: 'a1b2c3',
    stack: 'Shop',
    component: 'db',
    pullRequest: { repository: 'acme/web', number: 12 },
  },
};

const jobWith = (over: Partial<BackupArtifact>): BackupJob =>
  ({
    id: 'j1',
    status: 'completed',
    createdAt: '2026-12-27T10:00:00.000Z',
    artifact: {
      id: 'b1',
      engineClass: 'database',
      sizeBytes: '10',
      itemCount: 0,
      locations: [{ id: 'l1', destinationId: 'd1', role: 'primary', state: 'available' }],
      createdAt: '2026-12-27T10:00:00.000Z',
      manifestSummary: LAST,
      ...over,
    },
  }) as unknown as BackupJob;

describe('the page of a backup job', () => {
  let fixture: ComponentFixture<JobDetailComponent>;
  let service: { [key: string]: unknown; deleteLastBackup: jasmine.Spy };
  let navigate: jasmine.Spy;
  let confirm: jasmine.Spy;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => (element().textContent ?? '').replace(/\s+/g, ' ');
  const button = () =>
    element().querySelector<HTMLButtonElement>('[data-testid="delete-last-backup"]');
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  async function render(over: Partial<BackupArtifact> = {}, may = ['cluster:destroy']) {
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    service = {
      loadJob: async () => jobWith(over),
      getJob: async () => jobWith(over),
      error: signal(null),
      deleteLastBackup: jasmine.createSpy('deleteLastBackup'),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: BackupService, useValue: service },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToastService, useValue: { showSuccess: () => undefined } },
        { provide: PermissionService, useValue: { can: (key: string) => may.includes(key) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'j1' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(JobDetailComponent);
    fixture.detectChanges();
    await settle();
  }

  it('says where a last backup came from, and deletes it after a yes', async () => {
    await render();
    expect(text()).toContain('db in the temporary instance a1b2c3 of Shop, pull request #12');
    service.deleteLastBackup.and.resolveTo({ deleted: true, reason: null });
    button()!.click();
    await settle();
    expect(confirm.calls.mostRecent().args[0].body).toContain('It cannot be undone.');
    expect(service.deleteLastBackup).toHaveBeenCalledOnceWith('b1');
    expect(navigate).toHaveBeenCalledOnceWith(['/management/backup/jobs']);
  });

  it('stays with the reason while its storage does not answer, and restores it no more', async () => {
    await render();
    expect(text()).toContain('Restore');
    service.deleteLastBackup.and.resolveTo({ deleted: false, reason: 'backups-eu is away.' });
    button()!.click();
    await settle();
    expect(text()).toContain('backups-eu is away.');
    expect(navigate).not.toHaveBeenCalled();
    expect(element().querySelector('a[href*="kind=database"]')).toBeNull();
  });

  it('deletes no other backup, and offers it to nobody who may not', async () => {
    await render({ manifestSummary: {} });
    expect(button()).toBeNull();
    TestBed.resetTestingModule();
    await render({}, ['app:deploy']);
    expect(text()).toContain('Last backup of');
    expect(button()).toBeNull();
  });

  it('says that it is being deleted to whoever opens it later', async () => {
    await render({ metadata: { deletionAskedAt: '2026-12-27T10:00:00.000Z' } });
    expect(text()).toContain('Not deleted yet');
    expect(text()).toContain('goes on trying to delete it');
    expect(button()).not.toBeNull();
    expect(element().querySelector('a[href*="kind=database"]')).toBeNull();
  });

  it('does not say that it is being deleted when that was refused', async () => {
    await render();
    service.deleteLastBackup.and.rejectWith({ error: { message: 'A restore is reading it.' } });
    button()!.click();
    await settle();
    expect(text()).toContain('A restore is reading it.');
    expect(text()).not.toContain('Not deleted yet');
  });

  it('offers nothing for one that is not stored', async () => {
    const at = (state: string) => [{ id: 'l1', destinationId: 'd1', role: 'primary', state }];
    for (const locations of [[], at('uploading'), at('failed')]) {
      await render({ locations } as unknown as Partial<BackupArtifact>);
      expect(button()).toBeNull();
      expect(element().querySelector('a[href*="kind=database"]')).toBeNull();
      TestBed.resetTestingModule();
    }
  });
});
