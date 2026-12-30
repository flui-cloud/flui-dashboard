import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { HeldInstancesDialog } from './held-instances-dialog';

describe('losing the temporary instances of a project or a stack', () => {
  it('lists them, and is only agreed to by writing the name', () => {
    const close = jasmine.createSpy('close');
    const data = {
      name: 'Shop',
      held: [{ id: 'i1', name: 'Shop (a1)', state: 'removal_blocked' }],
      confirmLabel: 'Remove and delete project',
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: data },
        { provide: DialogRef, useValue: { close } },
      ],
    });
    const fixture = TestBed.createComponent(HeldInstancesDialog);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const agree = element.querySelector<HTMLButtonElement>(
      '[data-testid="remove-held-instances"]',
    )!;
    expect(element.textContent).toContain('Shop (a1)');
    expect(element.textContent).toContain('Removal blocked');
    expect(agree.disabled).toBeTrue();
    const input = element.querySelector('input')!;
    input.value = 'Shop';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    agree.click();
    expect(close).toHaveBeenCalledOnceWith(true);
  });
});
