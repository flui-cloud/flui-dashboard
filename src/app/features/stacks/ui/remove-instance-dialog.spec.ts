import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CopiesService, InstanceRemoval } from '../data/copies.service';
import { answered, testInstance, testLastBackup } from '../testing/copy-fixture';
import { inView } from '../testing/in-view';
import { RemoveInstanceDialog } from './remove-instance-dialog';

const HOLDS: InstanceRemoval = {
  applications: [{ id: '1', name: 'web' }],
  databases: [{ id: '2', name: 'db', engine: 'postgres' }],
  volumes: [{ name: 'data', applicationName: 'db', sizeLabel: '10 GiB' }],
  totalBytes: 1,
  totalLabel: '10 GiB',
  volumesKnown: true,
  dataWarning: 'What was written in it is lost.',
  notes: [],
  lastBackup: {
    possible: true,
    reason: null,
    databases: [{ name: 'db', destination: 'backups-eu' }],
    notKept: ['"files": its files are not backed up.'],
    keptUntil: '2027-01-27T10:00:00.000Z',
  },
};

describe('removing a temporary instance', () => {
  let fixture: ComponentFixture<RemoveInstanceDialog>;
  let remove: jasmine.Spy;
  let close: jasmine.Spy;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const button = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="remove-instance"]',
    )!;

  async function render(
    removalOf: () => Promise<InstanceRemoval>,
    { lastBackup = false, instance = testInstance() } = {},
  ): Promise<void> {
    remove = jasmine.createSpy('remove').and.resolveTo();
    close = jasmine.createSpy('close');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DIALOG_DATA,
          useValue: { store: { instance: signal(instance), remove }, lastBackup },
        },
        { provide: DialogRef, useValue: { close } },
        { provide: CopiesService, useValue: { removalOf } },
      ],
    });
    fixture = TestBed.createComponent(RemoveInstanceDialog);
    fixture.detectChanges();
    await answered(fixture);
  }

  it('says first what goes with it', async () => {
    await render(async () => HOLDS);
    expect(text()).toContain('db (postgres)');
    expect(text()).toContain('data of db, 10 GiB');
    expect(text()).toContain('What was written in it is lost.');
    expect(inView(fixture.nativeElement)).toContain('Its data cannot be recovered');
    button().click();
    await answered(fixture);
    expect(remove).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  describe('with a last backup of its databases', () => {
    const box = () =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
        '[data-testid="last-backup"]',
      )!;
    const press = async () => {
      button().click();
      await answered(fixture);
    };

    it('says what is kept, where, until when, and what is not, before it is asked for', async () => {
      await render(async () => HOLDS);
      expect(text()).toContain('Kept until 27 Jan');
      expect(text()).toContain('db, in backups-eu');
      expect(text()).toContain('"files": its files are not backed up.');
      expect(inView(fixture.nativeElement)).toContain('Lost all the same');
      expect(box().checked).toBeFalse();
      const loses = 'Only these are kept. All other data is lost.';
      expect(inView(fixture.nativeElement)).not.toContain(loses);
      box().click();
      fixture.detectChanges();
      expect(inView(fixture.nativeElement)).toContain(loses);
      expect(button().textContent).toContain('Back up, then remove');
      await press();
      expect(remove).toHaveBeenCalledOnceWith(true);
    });

    it('asks for none unless somebody does', async () => {
      await render(async () => HOLDS);
      await press();
      expect(remove).toHaveBeenCalledOnceWith(false);
    });

    it('goes without one when it waits for it and nobody wants it any more', async () => {
      const instance = testInstance({ state: 'removal_blocked', lastBackup: testLastBackup() });
      await render(async () => HOLDS, { instance });
      expect(button().textContent).toContain('Remove without a last backup');
      await press();
      expect(remove).toHaveBeenCalledOnceWith(false);
    });

    it('says why none can be made, and what happens first when one can', async () => {
      const no = { ...HOLDS.lastBackup, possible: false, reason: 'It never became ready.' };
      await render(async () => ({ ...HOLDS, lastBackup: no }), { lastBackup: true });
      expect(box()).toBeNull();
      expect(text()).toContain('It never became ready.');
      expect(button().textContent).toContain('Remove instance');
      await press();
      expect(remove).toHaveBeenCalledOnceWith(false);
      TestBed.resetTestingModule();
      const first = { ...HOLDS.lastBackup, reason: 'It is woken first.' };
      await render(async () => ({ ...HOLDS, lastBackup: first }), { lastBackup: true });
      expect(text()).toContain('It is woken first.');
      expect(box().checked).toBeTrue();
    });

    it('asks as before with an older API', async () => {
      const older = { ...HOLDS, lastBackup: undefined } as unknown as InstanceRemoval;
      await render(async () => older, { lastBackup: true });
      expect(box()).toBeNull();
      await press();
      expect(remove).toHaveBeenCalledOnceWith(undefined);
    });
  });

  it('stays open with the reason when it is refused', async () => {
    await render(async () => ({ ...HOLDS, volumesKnown: false }));
    expect(text()).toContain('Its volumes could not be read');
    remove.and.rejectWith(new HttpErrorResponse({ status: 403 }));
    button().click();
    await answered(fixture);
    expect(text()).toContain('You may not remove this.');
    expect(close).not.toHaveBeenCalled();
  });

  it('cannot be confirmed until what goes with it is read', async () => {
    let fails = true;
    await render(async () => {
      if (fails) throw new HttpErrorResponse({ status: 500 });
      return HOLDS;
    });
    expect(text()).toContain('Could not read what it holds');
    expect(button().disabled).toBeTrue();
    fails = false;
    const again = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((b) => /again/i.test(b.textContent ?? ''))!;
    again.click();
    await answered(fixture);
    expect(button().disabled).toBeFalse();
  });

  it('is asked once, however often it is pressed', async () => {
    await render(async () => HOLDS);
    remove.and.returnValue(new Promise(() => undefined));
    button().click();
    button().click();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('does not say that nothing was removed when Flui did not answer', async () => {
    await render(async () => HOLDS);
    remove.and.rejectWith(new HttpErrorResponse({ status: 504 }));
    button().click();
    await answered(fixture);
    expect(text()).toContain('Flui did not answer');
    expect(text()).not.toContain('Not removed');
  });
});
