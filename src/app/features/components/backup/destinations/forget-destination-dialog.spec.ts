import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { BackupDestination } from '../../../model/backup.models';
import { DestinationForgetPlan } from '../../../model/destination-forget.models';
import { DestinationForgetService } from '../../../service/destination-forget.service';
import { ForgetDestinationDialog } from './forget-destination-dialog';

const PLAN: DestinationForgetPlan = {
  destinationId: 'd1',
  name: 'shelf',
  bucket: 'my-space',
  pathPrefix: null,
  refusal: null,
  usedBy: [],
  backups: 3,
  platformBackups: 0,
  workspaceBackups: 0,
  encrypted: { fluiKey: 0, ownPassphrase: 3, keyFile: 0 },
  schedulesRemoved: [],
};

describe('ForgetDestinationDialog', () => {
  const ref = { close: jasmine.createSpy('close') };
  let forget: jasmine.Spy;

  async function open(plan: () => Promise<DestinationForgetPlan>) {
    ref.close.calls.reset();
    forget = jasmine.createSpy('forget').and.resolveTo(undefined);
    await TestBed.configureTestingModule({
      imports: [ForgetDestinationDialog],
      providers: [
        { provide: DIALOG_DATA, useValue: { id: 'd1', name: 'shelf' } as BackupDestination },
        { provide: DialogRef, useValue: ref },
        { provide: DestinationForgetService, useValue: { plan, forget } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ForgetDestinationDialog);
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const button = () => el.querySelector<HTMLButtonElement>('[data-testid="forget-confirm"]');
    const type = async (text: string) => {
      const input = el.querySelector<HTMLInputElement>('#forget-destination-name')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await settle();
    };
    return { el, button, type, settle };
  }

  it('says how many backups are lost and which key to keep, and wants the name', async () => {
    const { el, button, type, settle } = await open(() => Promise.resolve(PLAN));
    expect(el.textContent).toContain('None is deleted');
    expect(el.textContent).toContain('3 backups can no longer be restored from Flui');
    expect(el.textContent).toContain('Keep the passphrase you chose');
    expect(button()!.disabled).toBeTrue();
    await type('shel');
    expect(button()!.disabled).toBeTrue();
    await type('shelf');
    button()!.click();
    await settle();
    expect(forget).toHaveBeenCalledOnceWith('d1');
    expect(ref.close).toHaveBeenCalledOnceWith(true);
  });

  it('does not promise a key where Flui has the only one', async () => {
    const { el } = await open(() =>
      Promise.resolve({ ...PLAN, encrypted: { fluiKey: 3, ownPassphrase: 0, keyFile: 0 } }),
    );
    expect(el.textContent).toContain('cannot be opened afterwards');
    expect(el.textContent).not.toContain('Keep the');
  });

  it('asks for no name when no backup is lost', async () => {
    const { el, button } = await open(() => Promise.resolve({ ...PLAN, backups: 0 }));
    expect(el.querySelector('#forget-destination-name')).toBeNull();
    expect(button()!.disabled).toBeFalse();
  });

  it('names what uses it and offers no way through', async () => {
    const { el, button } = await open(() =>
      Promise.resolve({
        ...PLAN,
        refusal: 'in use',
        usedBy: [{ kind: 'schedule', id: 'p1', name: 'nightly', cluster: 'prod' }],
      }),
    );
    expect(el.textContent).toContain('shelf is in use');
    expect(el.textContent).toContain('Schedule nightly (prod)');
    expect(button()).toBeNull();
  });

  it('stays open and says why when it is refused at the last moment', async () => {
    const { el, type, button, settle } = await open(() => Promise.resolve(PLAN));
    forget.and.rejectWith({ error: { message: 'nightly uses it' } });
    await type('shelf');
    button()!.click();
    await settle();
    await settle();
    expect(el.textContent).toContain('nightly uses it');
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('removes nothing when the check fails', async () => {
    const { el, button } = await open(() => Promise.reject(new Error('down')));
    expect(el.textContent).toContain('Could not check what uses it');
    expect(button()!.disabled).toBeTrue();
  });
});
