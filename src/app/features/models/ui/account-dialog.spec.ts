import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { ModelsService } from '../data/models.service';
import { AccountDialog, EditedAccount } from './account-dialog';

describe('the account of a provider', () => {
  const open = (data: EditedAccount | null) => {
    const api = jasmine.createSpyObj<ModelsService>('ModelsService', ['connect', 'change']);
    api.connect.and.resolveTo({} as never);
    api.change.and.resolveTo({} as never);
    const ref = { close: jasmine.createSpy('close') };
    TestBed.configureTestingModule({
      imports: [AccountDialog],
      providers: [
        { provide: ModelsService, useValue: api },
        { provide: DialogRef, useValue: ref },
        { provide: DIALOG_DATA, useValue: data },
      ],
    });
    const fixture = TestBed.createComponent(AccountDialog);
    fixture.detectChanges();
    const write = (id: string, value: string) => {
      const field = fixture.nativeElement.querySelector(`#${id}`);
      field.value = value;
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
      fixture.detectChanges();
    };
    const send = async () => {
      fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { api, ref, write, send };
  };

  it('is changed without its key when the field is left empty', async () => {
    const { api, ref, write, send } = open({ id: 'conn-1', label: 'Mistral', country: null });
    write('account-country', 'FR');
    await send();
    const [id, change] = api.change.calls.mostRecent().args;
    expect(id).toBe('conn-1');
    expect(change.country).toBe('FR');
    expect(change.apiKey).toBeUndefined();
    expect(ref.close).toHaveBeenCalledWith(true);
  });

  it('is not connected without a key', async () => {
    const { api, ref, send } = open(null);
    await send();
    expect(api.connect).not.toHaveBeenCalled();
    expect(ref.close).not.toHaveBeenCalled();
  });
});
