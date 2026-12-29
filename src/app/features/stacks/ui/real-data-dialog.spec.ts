import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { answered, testChoice, testNoted, testRealPlan, testStop } from '../testing/copy-fixture';
import { RealDataDialog } from './real-data-dialog';

describe('copying the data of the original into a copy that is there', () => {
  let fixture: ComponentFixture<RealDataDialog>;
  const take = jasmine.createSpy('take');
  const ref = { close: jasmine.createSpy('close') };
  let plan: ReturnType<typeof testRealPlan>;
  const element = () => fixture.nativeElement as HTMLElement;
  const button = () =>
    element().querySelector<HTMLButtonElement>('[data-testid="take-real-data"]')!;

  beforeEach(async () => {
    plan = testRealPlan();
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
            plan: async () => plan,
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

  it('says that what is in it is lost only when something is, or when an API does not tell', async () => {
    const said = async (now: typeof plan) => {
      plan = now;
      const again = TestBed.createComponent(RealDataDialog);
      await answered(again);
      const root = again.nativeElement as HTMLElement;
      const label = root.querySelector('label[for="real-data-confirm"]')!.textContent!;
      return [
        root.textContent!.includes('What it has is thrown away. Nothing is written'),
        label.includes('lose what is in this copy now'),
      ];
    };
    expect(await said(testRealPlan())).toEqual([false, false]);
    expect(await said(testRealPlan(testNoted(['data_replaced', 'Gone.'])))).toEqual([true, true]);
    const older = testRealPlan();
    delete (older as Partial<typeof older>).noted;
    expect(await said(older)).toEqual([true, true]);
  });

  it('asks Flui again once the original is left running for files that need it stopped', async () => {
    const web = (use: 'copy' | 'empty') => testChoice({ component: 'web', onlyStopped: true, use });
    plan = testRealPlan({ choices: [web('copy')], stop: testStop() });
    const again = TestBed.createComponent(RealDataDialog);
    await answered(again);
    const root = again.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="stop-facts"]')).not.toBeNull();
    plan = testRealPlan({ choices: [testChoice(), web('empty')], stop: testStop() });
    root.querySelector<HTMLInputElement>('[data-testid="stop-no"]')!.click();
    await answered(again);
    expect(root.querySelector('[data-testid="stop-facts"]')).toBeNull();
    expect(root.querySelector<HTMLSelectElement>('[aria-label="Data of web"]')!.value).toBe(
      'empty',
    );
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
