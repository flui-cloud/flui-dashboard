import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { ConfirmService } from '../../../../ui/overlays/confirm';
import { KeptDestination } from '../../../model/destination-forget.models';
import { DestinationForgetService } from '../../../service/destination-forget.service';
import { KeptDestinationsComponent } from './kept-destinations.component';

const SHELF = {
  id: 'd1',
  name: 'shelf',
  bucket: 'my-space',
  pathPrefix: 'flui',
  backups: 3,
  keptAt: '2027-01-01T10:00:00.000Z',
} as KeptDestination;

describe('KeptDestinationsComponent', () => {
  async function show(list: KeptDestination[], sure = true) {
    const navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    const deleteKept = jasmine.createSpy('deleteKept').and.resolveTo(undefined);
    await TestBed.configureTestingModule({
      imports: [KeptDestinationsComponent],
      providers: [
        { provide: Router, useValue: { navigate } },
        { provide: ConfirmService, useValue: { confirm: () => Promise.resolve(sure) } },
        { provide: PermissionService, useValue: { can: () => true } },
        {
          provide: DestinationForgetService,
          useValue: { kept: signal(list), loadKept: () => Promise.resolve(), deleteKept },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(KeptDestinationsComponent);
    fixture.detectChanges();
    const act = async (action: string) => {
      (
        fixture.componentInstance as unknown as {
          onAction(k: KeptDestination, a: string): void;
        }
      ).onAction(SHELF, action);
      await fixture.whenStable();
    };
    return { el: fixture.nativeElement as HTMLElement, act, navigate, deleteKept };
  }

  it('takes no room when nothing was removed', async () => {
    expect((await show([])).el.textContent?.trim()).toBe('');
  });

  it('opens the form on the storage to connect again', async () => {
    const { el, act, navigate } = await show([SHELF]);
    expect(el.textContent).toContain('my-space/flui');
    await act('connect');
    expect(navigate).toHaveBeenCalledOnceWith(['/management/backup/destinations/new'], {
      queryParams: { kept: 'd1' },
    });
  });

  it('deletes only after a yes', async () => {
    const no = await show([SHELF], false);
    await no.act('delete');
    expect(no.deleteKept).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const yes = await show([SHELF]);
    await yes.act('delete');
    expect(yes.deleteKept).toHaveBeenCalledOnceWith('d1');
  });
});
