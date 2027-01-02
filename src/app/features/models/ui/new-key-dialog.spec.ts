import { Clipboard } from '@angular/cdk/clipboard';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ToastService } from '../../../shared/services/toast.service';
import { access } from '../testing/models-fixture';
import { NewKeyDialog } from './new-key-dialog';

describe('a new key to paste', () => {
  it('is copied and never written on screen, and mask mode forgets it', async () => {
    const masked = signal(false);
    const ref = { close: () => undefined, disableClose: false };
    const copy = jasmine.createSpy('copy').and.returnValue(true);
    const newKeyToPaste = jasmine
      .createSpy('newKeyToPaste')
      .and.resolveTo({ address: 'http://gateway/v1', key: 'Bearer sk-flui-secret' });
    TestBed.configureTestingModule({
      imports: [NewKeyDialog],
      providers: [
        { provide: DialogRef, useValue: ref },
        { provide: Clipboard, useValue: { copy } },
        { provide: ToastService, useValue: { showSuccess: () => undefined } },
        { provide: MaskModeService, useValue: { enabled: masked } },
        {
          provide: DIALOG_DATA,
          useValue: { newKeyToPaste, access: signal(access({ setIn: 'AI Center' })) },
        },
      ],
    });
    const fixture = TestBed.createComponent(NewKeyDialog);
    fixture.detectChanges();
    const find = (id: string) =>
      fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;
    expect(newKeyToPaste).not.toHaveBeenCalled();
    find('make-key')!.click();
    expect(ref.disableClose).toBeTrue();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(ref.disableClose).toBeFalse();
    expect(fixture.nativeElement.textContent).not.toContain('sk-flui');
    find('copy-key')!.click();
    expect(copy).toHaveBeenCalledOnceWith('Bearer sk-flui-secret');

    masked.set(true);
    fixture.detectChanges();
    masked.set(false);
    fixture.detectChanges();
    expect(find('copy-key')).toBeNull();
  });
});
