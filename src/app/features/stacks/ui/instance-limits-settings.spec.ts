import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { InstanceLimits } from '../data/instance-limits';
import { testSettings } from '../testing/copy-fixture';
import { InstanceLimitsService } from '../data/instance-limits.service';
import { InstanceLimitsSettings } from './instance-limits-settings';

const LIMITS: InstanceLimits = {
  perStack: 4,
  perProject: 6,
  perInstallation: 12,
  cpuMillicores: 2500,
  memoryMi: 1536,
  storageMi: 10240,
  maxHours: 100,
  diskMustHold: false,
  sleepAfterHours: null,
  openAddresses: false,
};

describe('the limits of temporary instances', () => {
  let fixture: ComponentFixture<InstanceLimitsSettings>;
  let service: jasmine.SpyObj<InstanceLimitsService>;
  let confirm: jasmine.Spy;
  const element = () => fixture.nativeElement as HTMLElement;
  const input = (key: string) => element().querySelector<HTMLInputElement>(`#limit-${key}`)!;
  const button = (id: string) =>
    element().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const type = (key: string, value: string) => {
    input(key).value = value;
    input(key).dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<InstanceLimitsService>('InstanceLimitsService', [
      'read',
      'save',
      'useDefaults',
    ]);
    service.read.and.resolveTo(testSettings(LIMITS));
    service.save.and.callFake(async (limits) => testSettings(limits));
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [InstanceLimitsSettings],
      providers: [
        { provide: InstanceLimitsService, useValue: service },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToastService, useValue: { showSuccess: () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(InstanceLimitsSettings);
    fixture.detectChanges();
  });

  it('shows what the API says, in units a person uses', async () => {
    await settle();
    expect(input('cpuMillicores').value).toBe('2.5');
    expect(input('memoryMi').value).toBe('1.5');
    expect(input('perStack').value).toBe('4');
    expect(button('save-limits').disabled).toBeTrue();
  });

  it('sends every limit, back in the units of the API', async () => {
    await settle();
    type('memoryMi', '3');
    button('save-limits').click();
    await settle();
    expect(service.save).toHaveBeenCalledOnceWith({ ...LIMITS, memoryMi: 3072 });
    expect(button('save-limits').disabled).toBeTrue();
  });

  it('does not send what is not a number', async () => {
    await settle();
    for (const text of ['', 'many', '-1', '1.5']) {
      type('perStack', text);
      expect(button('save-limits').disabled).withContext(text).toBeTrue();
    }
  });

  it('says the default of each and what is out of range, before it is sent', async () => {
    await settle();
    expect(element().textContent).toContain('Default: 4');
    type('cpuMillicores', '999');
    expect(element().textContent).toContain('At most 256.');
    expect(button('save-limits').disabled).toBeTrue();
  });

  it('says a refusal with the name and the unit on screen', async () => {
    await settle();
    const message = ['cpuMillicores must not be greater than 256000'];
    service.save.and.rejectWith(new HttpErrorResponse({ status: 400, error: { message } }));
    type('cpuMillicores', '200');
    button('save-limits').click();
    await settle();
    expect(element().textContent).toContain('CPU: at most 256 cores.');
    expect(input('cpuMillicores').value).toBe('200');
  });

  it('takes the defaults from the API, once confirmed', async () => {
    await settle();
    confirm.and.resolveTo(false);
    button('default-limits').click();
    await settle();
    expect(service.useDefaults).not.toHaveBeenCalled();
    confirm.and.resolveTo(true);
    service.useDefaults.and.resolveTo(testSettings({ ...LIMITS, perStack: 7 }));
    button('default-limits').click();
    await settle();
    expect(input('perStack').value).toBe('7');
  });

  it('can be read again after a failure', async () => {
    service.read.and.rejectWith(new HttpErrorResponse({ status: 500 }));
    const again = TestBed.createComponent(InstanceLimitsSettings);
    fixture = again;
    fixture.detectChanges();
    await settle();
    expect(element().textContent).toContain('Could not load the limits');
    service.read.and.resolveTo(testSettings(LIMITS));
    element().querySelector('button')!.click();
    await settle();
    await settle();
    expect(input('perStack').value).toBe('4');
  });

  it('lets instances sleep by themselves, or never when nothing is written', async () => {
    await settle();
    expect(input('sleepAfterHours').placeholder).toBe('Never');
    type('sleepAfterHours', '400');
    expect(element().textContent).toContain('At most 336.');
    type('sleepAfterHours', '12');
    button('save-limits').click();
    await settle();
    expect(service.save).toHaveBeenCalledWith({ ...LIMITS, sleepAfterHours: 12 });
    type('sleepAfterHours', '');
    button('save-limits').click();
    await settle();
    expect(service.save).toHaveBeenCalledWith({ ...LIMITS, sleepAfterHours: null });
  });

  describe('of instances anybody can open', () => {
    const box = () => element().querySelector<HTMLInputElement>('[data-testid="open-addresses"]')!;
    const press = async () => {
      box().click();
      fixture.detectChanges();
      button('save-limits').click();
      await settle();
    };

    it('are allowed only once somebody read what it means', async () => {
      await settle();
      expect(box().checked).toBeFalse();
      confirm.and.resolveTo(false);
      await press();
      expect(confirm.calls.mostRecent().args[0].body).toContain('without a sign-in');
      expect(service.save).not.toHaveBeenCalled();
      confirm.and.resolveTo(true);
      button('save-limits').click();
      await settle();
      expect(service.save).toHaveBeenCalledOnceWith({ ...LIMITS, openAddresses: true });
    });

    it('are turned off without a question, saying what stays', async () => {
      service.read.and.resolveTo(testSettings({ ...LIMITS, openAddresses: true }));
      fixture = TestBed.createComponent(InstanceLimitsSettings);
      fixture.detectChanges();
      await settle();
      box().click();
      fixture.detectChanges();
      expect(element().textContent).toContain('stay open until their end');
      button('save-limits').click();
      await settle();
      expect(confirm).not.toHaveBeenCalled();
      expect(service.save).toHaveBeenCalledOnceWith({ ...LIMITS, openAddresses: false });
    });

    it('are not offered, nor sent, where Flui knows nothing of them', async () => {
      const older = testSettings(LIMITS) as Partial<ReturnType<typeof testSettings>>;
      delete older.openAddresses;
      service.read.and.resolveTo(older as ReturnType<typeof testSettings>);
      fixture = TestBed.createComponent(InstanceLimitsSettings);
      fixture.detectChanges();
      await settle();
      expect(box()).toBeNull();
      type('perStack', '5');
      button('save-limits').click();
      await settle();
      expect('openAddresses' in service.save.calls.mostRecent().args[0]).toBeFalse();
    });
  });
});
