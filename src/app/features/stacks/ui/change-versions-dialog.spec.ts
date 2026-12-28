import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import type { InstanceDetail } from '../data/copies.service';
import { answered, testData, testInstance } from '../testing/copy-fixture';
import { ChangeVersionsDialog } from './change-versions-dialog';

describe('changing the versions of an instance', () => {
  let fixture: ComponentFixture<ChangeVersionsDialog>;
  const ref = { close: jasmine.createSpy('close') };
  const change = jasmine.createSpy('changeVersions');
  const element = () => fixture.nativeElement as HTMLElement;
  const box = () => element().querySelector<HTMLInputElement>('[data-testid="save-data"]');

  async function render(over: Partial<InstanceDetail>, canSave: boolean): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        { provide: DialogRef, useValue: ref },
        { provide: MaskModeService, useValue: { enabled: signal(false) } },
        {
          provide: DIALOG_DATA,
          useValue: {
            instance: signal(testInstance(over)),
            savedAt: signal(over.data?.savedAt ?? null),
            canSaveData: async () => canSave,
            changeVersions: change,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ChangeVersionsDialog);
    await answered(fixture);
  }

  async function save(): Promise<void> {
    (fixture.componentInstance as unknown as { set(c: string, choice: object): void }).set('web', {
      from: 'tag',
      ref: 'v2',
    });
    fixture.detectChanges();
    element().querySelector<HTMLButtonElement>('[data-testid="change-versions"]')!.click();
    await answered(fixture);
  }

  beforeEach(() => {
    change.calls.reset();
    change.and.resolveTo();
    ref.close.calls.reset();
  });

  it('saves its data first only when it is asked to', async () => {
    await render({}, true);
    box()!.click();
    await save();
    expect(change.calls.mostRecent().args[1]).toEqual({ dataChecked: false, saveData: true });
    expect(ref.close).toHaveBeenCalled();
  });

  it('says that all of it stops, for how long and what is not saved, before it is asked', async () => {
    const line = 'What "cache" has is in memory only. It is not saved.';
    const said = () => element().querySelector('[data-testid="stops-to-save"]')?.textContent ?? '';
    await render({ data: testData({ saveMinutes: 7, notKept: [line] }) }, true);
    expect(said()).toBe('');
    box()!.click();
    fixture.detectChanges();
    expect(said()).toContain('All of it stops while its data is saved');
    expect(said()).toContain('about 7 minutes');
    expect(said()).toContain(line);
  });

  it('says which new backup the other versions start on, when one waits', async () => {
    const takenAt = new Date(Date.now() - 2 * 3_600_000).toISOString();
    await render({ newBackups: [{ component: 'db', artifactId: 'b1', takenAt }] }, false);
    expect(element().textContent).toContain('Changing versions loads the backup of db');
    expect(element().textContent).toContain('(2 h ago), for the earlier request');
    expect(element().textContent).not.toContain('on the data they have');
  });

  it('does not offer it when there is nothing to save', async () => {
    await render({}, false);
    expect(box()).toBeNull();
    await save();
    expect(change.calls.mostRecent().args[1]).toEqual({ dataChecked: false, saveData: false });
  });

  it('says that what was saved before is replaced', async () => {
    await render({ data: testData({ savedAt: '2026-12-27T09:59:00Z' }) }, true);
    expect(element().textContent).toContain('It replaces what was saved on 27 Dec');
  });

  it('can be confirmed while the name of the version is still being typed', async () => {
    await render({}, false);
    const go = () => element().querySelector<HTMLButtonElement>('[data-testid="change-versions"]')!;
    const source = element().querySelector('select')!;
    source.value = 'tag';
    source.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(go().disabled).toBeTrue();
    const name = element().querySelector<HTMLInputElement>('input:not([type="checkbox"])')!;
    name.value = 'v2';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(go().disabled).toBeFalse();
  });

  it('shows why the API could not save, as the API says it', async () => {
    const message =
      'Nothing of this temporary instance keeps data on a volume, so there is nothing to save.';
    change.and.rejectWith(
      new HttpErrorResponse({
        status: 409,
        error: { code: 'STACK_INSTANCE_CANNOT_SAVE', message },
      }),
    );
    await render({}, true);
    box()!.click();
    await save();
    expect(element().textContent).toContain(message);
    expect(ref.close).not.toHaveBeenCalled();
  });
});
