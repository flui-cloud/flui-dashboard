import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { StacksService } from '../data/stacks.service';
import { ExportStackDialog } from './export-stack-dialog';

describe('exporting a stack to a file', () => {
  let fixture: ComponentFixture<ExportStackDialog>;
  let ask: jasmine.Spy;
  const masked = signal(false);
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const download = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="download-stack"]',
    )!;

  async function open(): Promise<void> {
    TestBed.configureTestingModule({
      imports: [ExportStackDialog],
      providers: [
        { provide: DIALOG_DATA, useValue: { id: 's1', projectId: 'p1', name: 'Shop' } },
        { provide: DialogRef, useValue: { close: () => undefined } },
        { provide: StacksService, useValue: { export: ask } },
        { provide: MaskModeService, useValue: { enabled: masked } },
      ],
    });
    fixture = TestBed.createComponent(ExportStackDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    masked.set(false);
    ask = jasmine.createSpy('export').and.resolveTo({
      fileName: 'shop.stack.yaml',
      manifest: 'kind: Stack',
      notes: ['The size chosen for "photos" is not in the file.'],
    });
  });

  it('says what the file leaves out before it is saved', async () => {
    await open();
    expect(text()).toContain('The size chosen for "photos" is not in the file.');
    expect(download().disabled).toBeFalse();
  });

  it('gives the reason when the stack cannot be described', async () => {
    const said = '"api" was made from an image, which a stack file cannot say.';
    ask.and.rejectWith(new HttpErrorResponse({ status: 409, error: { message: said } }));
    await open();
    expect(text()).toContain(said);
    expect(download().disabled).toBeTrue();
  });

  it('never writes a file of masked names', async () => {
    masked.set(true);
    await open();
    expect(ask).not.toHaveBeenCalled();
    expect(text()).toContain('Mask mode is on');
    expect(download().disabled).toBeTrue();
  });
});
