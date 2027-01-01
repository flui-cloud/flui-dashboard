import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PermissionService } from '../../../../core/services/permission.service';
import { ConfirmService } from '../../../../ui/overlays/confirm';
import { BackupDestination } from '../../../model/backup.models';
import { BackupService } from '../../../service/backup.service';
import { DestinationRemovalService } from './destination-removal.service';
import { ForgetDestinationDialog } from './forget-destination-dialog';

describe('DestinationRemovalService', () => {
  const own = { id: 'd1', name: 'shelf', metadata: {} } as BackupDestination;
  const made = { ...own, metadata: { autoProvisioned: true } } as BackupDestination;

  function setup(allowed = true) {
    const open = jasmine.createSpy('open').and.returnValue({ closed: of(true) });
    const deleteDestination = jasmine.createSpy('delete').and.resolveTo(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: Dialog, useValue: { open } },
        { provide: ConfirmService, useValue: { confirm: () => Promise.resolve(true) } },
        { provide: BackupService, useValue: { deleteDestination } },
        { provide: PermissionService, useValue: { can: () => allowed } },
      ],
    });
    return { service: TestBed.inject(DestinationRemovalService), open, deleteDestination };
  }

  it('leaves own storage with its files', async () => {
    const { service, open, deleteDestination } = setup();
    expect(service.label(own)).toBe('Remove from Flui');
    expect(await service.remove(own)).toBeTrue();
    expect(open.calls.mostRecent().args[0]).toBe(ForgetDestinationDialog);
    expect(deleteDestination).not.toHaveBeenCalled();
  });

  it('deletes storage Flui made, as before', async () => {
    const { service, open, deleteDestination } = setup();
    expect(service.label(made)).toBe('Delete destination');
    expect(await service.remove(made)).toBeTrue();
    expect(open).not.toHaveBeenCalled();
    expect(deleteDestination).toHaveBeenCalledOnceWith('d1');
  });

  it('offers only the deletion of an empty one to who may not leave backups behind', () => {
    expect(setup(false).service.label(own)).toBe('Delete destination');
  });
});
