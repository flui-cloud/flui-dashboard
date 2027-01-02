import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { ModelOfferDto } from '../../../core/api';
import { InferenceSettingsService } from '../../service/inference-settings.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { InferenceConnectionsComponent } from './inference-connections.component';

const ACME = {
  provider: 'acme',
  name: 'Acme Models',
  baseUrl: 'https://models.acme.example/v1',
  answersFrom: 'Norway',
  pricingUrl: 'https://acme.example/prices',
  keyLabel: 'Model token',
  keyHint: 'Console → Models',
  guide: {
    steps: [{ title: 'Create a token', why: 'For the models.', do: [], fields: ['apiKey'] }],
  },
} as ModelOfferDto;

const OTHER = { ...ACME, provider: 'other', name: 'Other Models' };

describe('deleting an LLM connection', () => {
  let fixture: ComponentFixture<InferenceConnectionsComponent>;
  let deleteConnection: jasmine.Spy;
  let held: string[];
  let confirm: jasmine.Spy;

  const connection = {
    id: 'conn-1',
    label: 'Mistral (prod)',
    baseUrl: 'https://api.mistral.ai/v1',
    models: [],
    isDefault: true,
  };

  const offers = signal<ModelOfferDto[]>([]);
  let loadOffers: jasmine.Spy;
  let connectOffer: jasmine.Spy;

  const build = async (): Promise<void> => {
    deleteConnection = jasmine.createSpy('deleteConnection').and.returnValue(of(void 0));
    offers.set([]);
    loadOffers = jasmine.createSpy('loadOffers').and.callFake(() => offers.set([ACME, OTHER]));
    connectOffer = jasmine.createSpy('connectOffer').and.returnValue(of(connection));
    const service = {
      connections: signal([connection]),
      offers,
      loadOffers,
      connectOffer,
      isHosted: signal(false),
      loadConnections: jasmine.createSpy('loadConnections'),
      deleteConnection,
      validateConnection: jasmine
        .createSpy('validateConnection')
        .and.returnValue(of({ success: true })),
      createConnection: jasmine.createSpy('createConnection').and.returnValue(of(connection)),
    };
    confirm = jasmine.createSpy('confirm').and.resolveTo(false);

    await TestBed.configureTestingModule({
      imports: [InferenceConnectionsComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: InferenceSettingsService, useValue: service },
        { provide: ConfirmService, useValue: { confirm } },
        {
          provide: PermissionService,
          useValue: {
            isAdmin: () => false,
            can: (key: string) => held.includes(key),
            isSectionReadOnly: () => false,
            hasSection: () => true,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InferenceConnectionsComponent);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    // A connection is the installation's credential to a model provider, so the
    // API asks for `integration:manage` to unplug one. Every case below is about
    // somebody who holds it; the last one is about somebody who does not.
    held = ['integration:manage'];
    await build();
  });

  const deleteButton = (): HTMLButtonElement =>
    fixture.nativeElement.querySelector('[data-testid="delete-connection-conn-1"]') ?? undefined;

  it('does not delete anything on the click itself', () => {
    deleteButton().click();
    fixture.detectChanges();
    expect(deleteConnection).not.toHaveBeenCalled();
  });

  it('asks first, and names what goes with it', () => {
    deleteButton().click();
    fixture.detectChanges();
    const options = confirm.calls.mostRecent().args[0];
    expect(options.title).toBe('Delete LLM connection');
    expect(options.body).toContain('cannot be undone');
    expect(options.body).toContain('Mistral (prod)');
    expect(options.body).toContain('The stored API key is deleted with it');
    expect(options.confirmLabel).toBe('Delete');
  });

  it('deletes once the person confirms', async () => {
    confirm.and.resolveTo(true);
    deleteButton().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(deleteConnection).toHaveBeenCalledWith('conn-1');
  });

  it('offers no delete at all to somebody who may not unplug the instance', async () => {
    held = [];
    TestBed.resetTestingModule();
    await build();
    expect(deleteButton()).toBeUndefined();
  });

  it('deletes nothing when the person backs out', async () => {
    deleteButton().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(deleteConnection).not.toHaveBeenCalled();
  });

  /**
   * Creating one is now the same permission as removing one. "You may plug in
   * but not unplug" was never a position; the button that acts on neither half
   * must not be offered to somebody the API will refuse.
   */
  it('offers no way to add one either, to the same person', async () => {
    held = [];
    TestBed.resetTestingModule();
    await build();

    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    );
    expect(buttons.find((b) => b.textContent?.includes('Add connection'))).toBeUndefined();
  });

  describe("with a provider's own models", () => {
    const host = (): HTMLElement => fixture.nativeElement;
    const button = (name: string) =>
      [...host().querySelectorAll('button')].find((b) => b.textContent?.trim() === name)!;

    function choose(preset: string): void {
      const select = host().querySelector<HTMLSelectElement>('#conn-preset')!;
      select.value = preset;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    function write(key: string): void {
      const input = host().querySelector<HTMLInputElement>('#credential-apiKey')!;
      input.value = key;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    beforeEach(() => {
      button('Add connection').click();
      fixture.detectChanges();
    });

    it('asks for them only when a connection is being added, and keeps the others', () => {
      expect(loadOffers).toHaveBeenCalledTimes(1);
      const names = [...host().querySelectorAll('#conn-preset option')].map((o) => o.textContent);
      expect(names).toEqual(['Acme Models', 'Other Models', 'Mistral', 'Custom']);
      expect(host().querySelector('#conn-url')).not.toBeNull();
    });

    it('asks for the key alone, and says where answers come from', () => {
      choose('acme');
      expect(host().textContent).toContain('Answers come from Norway');
      expect(host().querySelector('#conn-url')).toBeNull();
      write(' token ');
      host().querySelector<HTMLButtonElement>('[data-testid="wizard-next"]')!.click();
      fixture.detectChanges();
      expect(connectOffer).toHaveBeenCalledOnceWith('acme', { apiKey: 'token', isDefault: false });
      expect(host().querySelector('[data-testid="model-offer"]')).toBeNull();
    });

    it('does not carry the key of one provider to another', () => {
      choose('acme');
      write('for acme only');
      choose('other');
      expect(host().querySelector<HTMLInputElement>('#credential-apiKey')!.value).toBe('');
    });

    it('says why a key was refused, and keeps it there', () => {
      connectOffer.and.returnValue(
        throwError(() => ({ error: { message: 'Acme Models refuses this key.' } })),
      );
      choose('acme');
      write('wrong');
      host().querySelector<HTMLButtonElement>('[data-testid="wizard-next"]')!.click();
      fixture.detectChanges();
      expect(host().textContent).toContain('Acme Models refuses this key.');
    });
  });
});
