import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastService } from '../../../shared/services/toast.service';
import { CopiesService } from '../data/copies.service';
import type { InstanceDefaults } from '../data/stacks.service';
import { answered, testInstancePlan } from '../testing/copy-fixture';
import { testStack } from '../testing/stack-fixture';
import { inView } from '../testing/in-view';
import { InstanceDefaultsDialog } from './instance-defaults-dialog';

describe('what the instances of a stack start with', () => {
  let fixture: ComponentFixture<InstanceDefaultsDialog>;
  let save: jasmine.Spy;
  let close: jasmine.Spy;
  let openAddresses: boolean;
  let read: jasmine.Spy;
  const element = () => fixture.nativeElement as HTMLElement;
  const byId = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    element().querySelector<T>(`[data-testid="${id}"]`)!;
  const pick = async (id: string, value: string) => {
    const select = element().querySelector<HTMLSelectElement>(`#${id}`)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await answered(fixture);
  };
  const press = async () => {
    byId('save-defaults').click();
    await answered(fixture);
  };

  async function render(instanceDefaults: InstanceDefaults | null, readable = true): Promise<void> {
    save = jasmine.createSpy('setInstanceDefaults').and.resolveTo();
    close = jasmine.createSpy('close');
    read = jasmine.createSpy('readAgain').and.resolveTo(testStack({ instanceDefaults }));
    if (!readable) read.and.rejectWith(new HttpErrorResponse({ status: 503 }));
    const limits = { ...testInstancePlan().limits, maxHours: 100, openAddresses };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DIALOG_DATA,
          useValue: { readAgain: read, setInstanceDefaults: save },
        },
        { provide: DialogRef, useValue: { close } },
        {
          provide: CopiesService,
          useValue: { planInstance: async () => testInstancePlan({ limits }) },
        },
        { provide: ToastService, useValue: { showSuccess: () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(InstanceDefaultsDialog);
    fixture.detectChanges();
    await answered(fixture);
  }

  beforeEach(() => (openAddresses = false));

  it('sends back what it does not show', async () => {
    const said = { hours: 30, signIn: true, lastBackup: true } as InstanceDefaults;
    await render(said);
    await pick('network-mode', 'closed');
    await press();
    expect(save).toHaveBeenCalledOnceWith({ ...said, network: { mode: 'closed' } });
    expect(close).toHaveBeenCalled();
  });

  it('undoes nothing somebody else saved meanwhile', async () => {
    await render({ hours: 48, signIn: false });
    await pick('default-hours', '24');
    const now = { hours: 48, network: { mode: 'closed' as const } };
    read.and.resolveTo(testStack({ instanceDefaults: now }));
    await press();
    expect(save).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(byId('defaults-overtaken').textContent).toContain(
      'They can reach: Nothing outside of it',
    );
    expect(byId('save-defaults').disabled).toBeTrue();
    byId('defaults-overtaken').querySelector('button')!.click();
    await answered(fixture);
    await pick('default-hours', '24');
    await press();
    expect(save).toHaveBeenCalledOnceWith({ ...now, hours: 24 });
  });

  it('starts from the stack as it is now, or not at all', async () => {
    await render(null, false);
    expect(element().querySelector('fl-error-state')).not.toBeNull();
    expect(byId('save-defaults').disabled).toBeTrue();
  });

  it('keeps the keyboard in the list of addresses', async () => {
    await render({
      network: {
        mode: 'listed',
        addresses: [{ address: '198.51.100.7/32', ports: [{ port: 443, protocol: 'TCP' }] }],
      },
    });
    document.body.append(element());
    byId('add-address').focus();
    byId('add-address').click();
    await answered(fixture);
    expect(document.activeElement?.id).toBe('address-1');
    const remove = element().querySelector<HTMLButtonElement>('[aria-label="Remove address 2"]')!;
    remove.focus();
    remove.click();
    await answered(fixture);
    expect(document.activeElement).toBe(byId('add-address'));
  });

  it('says nothing once all is as usual', async () => {
    await render({ hours: 24, network: { mode: 'open' } });
    await pick('default-hours', '');
    await pick('network-mode', '');
    await press();
    expect(save).toHaveBeenCalledOnceWith({});
  });

  it('offers no sign-in only where it is allowed, and can always take it away', async () => {
    await render(null);
    expect(byId('default-without-sign-in')).toBeNull();
    TestBed.resetTestingModule();
    await render({ signIn: false });
    const except = 'One that shares applications with this stack asks for a sign-in';
    expect(fixture.nativeElement.textContent).toContain(except);
    expect(inView(fixture.nativeElement)).not.toContain(except);
    byId('default-without-sign-in').click();
    await press();
    expect(save).toHaveBeenCalledOnceWith({});
    TestBed.resetTestingModule();
    openAddresses = true;
    await render(null);
    byId('default-without-sign-in').click();
    await press();
    expect(save).toHaveBeenCalledOnceWith({ signIn: false });
  });

  it('stays open with what the API refused', async () => {
    await render(null);
    const error = { message: 'At most 100 hours here.' };
    save.and.rejectWith(new HttpErrorResponse({ status: 409, error }));
    await pick('default-hours', '72');
    await press();
    expect(element().textContent).toContain('At most 100 hours here.');
    expect(close).not.toHaveBeenCalled();
  });
});
