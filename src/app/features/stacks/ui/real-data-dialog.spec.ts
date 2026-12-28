import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { answered, testRealPlan } from '../testing/copy-fixture';
import { RealDataDialog } from './real-data-dialog';

describe('copying the data of the original into a copy that is there', () => {
  let fixture: ComponentFixture<RealDataDialog>;
  const take = jasmine.createSpy('take');
  const ref = { close: jasmine.createSpy('close') };
  const element = () => fixture.nativeElement as HTMLElement;
  const button = () =>
    element().querySelector<HTMLButtonElement>('[data-testid="take-real-data"]')!;

  beforeEach(async () => {
    take.calls.reset();
    ref.close.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        { provide: DialogRef, useValue: ref },
        { provide: MaskModeService, useValue: { enabled: signal(false) } },
        {
          provide: DIALOG_DATA,
          useValue: {
            title: 'Copy it again?',
            lost: 'What it has is thrown away.',
            confirmLabel: 'Copy the data',
            permanent: false,
            plan: async () => testRealPlan(),
            take,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(RealDataDialog);
    await answered(fixture);
    const input = element().querySelector<HTMLInputElement>('#real-data-confirm')!;
    input.value = 'Shop';
    input.dispatchEvent(new Event('input'));
    await answered(fixture);
  });

  it('is asked once, however often it is pressed', () => {
    take.and.returnValue(new Promise(() => undefined));
    button().click();
    button().click();
    expect(take).toHaveBeenCalledTimes(1);
  });

  it('does not say that nothing changed when Flui did not answer', async () => {
    take.and.rejectWith(new HttpErrorResponse({ status: 504 }));
    button().click();
    await answered(fixture);
    expect(element().textContent).toContain('Flui did not answer');
    expect(element().textContent).not.toContain('was not changed');
    expect(ref.close).not.toHaveBeenCalled();
  });
});
