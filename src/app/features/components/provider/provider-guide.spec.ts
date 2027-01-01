import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProviderDefinitionDto } from '../../../core/api';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ProvidersService } from '../../service/providers.service';
import { ProviderConfigurationWizardComponent } from './provider-configuration-wizard.component';

const field = (key: string, over = {}) => ({
  key,
  label: key,
  secret: false,
  required: true,
  ...over,
});

const NORTH = {
  id: 'north',
  displayName: 'North',
  description: 'A provider',
  credentialFields: {
    type: 'fields',
    fields: [
      field('client'),
      field('secret', { secret: true }),
      field('group', { required: false }),
    ],
    guide: {
      needs: 'You need the owner role.',
      steps: [
        {
          title: 'Create the application',
          why: 'It signs in for Flui.',
          do: [{ text: 'Press **New**.', link: { label: 'Open', url: 'https://north.example' } }],
          shows: { where: 'Overview', rows: [{ name: 'Client ID', mark: 'copy' }] },
          fields: ['client'],
        },
        { title: 'Create its key', why: 'Shown once.', do: [], fields: ['secret'] },
        { title: 'Choose a group', why: 'If needed.', do: [], fields: ['group'], optional: true },
      ],
      checks: { client: { pattern: '^c-', example: 'c-1' }, secret: {} },
      command: { does: 'It does it all.', run: 'make it', finds: { client: 'client: (\\S+)' } },
      remove: 'Delete the application.',
    },
  },
} as unknown as ProviderDefinitionDto;

const TWO_SECRETS = structuredClone(NORTH) as unknown as {
  credentialFields: { supportsExpiry: boolean; fields: { key: string; secret: boolean }[] };
};
TWO_SECRETS.credentialFields.supportsExpiry = true;
TWO_SECRETS.credentialFields.fields[2].secret = true;

const REGIONS = [{ id: 'one', name: 'One', displayName: 'One', available: true }];

describe('connecting a provider by its guide', () => {
  const build = async (guest = false, provider = NORTH) => {
    const providers = {
      getProviderRegions: jasmine.createSpy('regions').and.resolveTo(REGIONS),
      validateProvider: jasmine.createSpy('validate').and.resolveTo({ success: true }),
      configureProvider: jasmine.createSpy('configure').and.resolveTo({}),
    };
    TestBed.configureTestingModule({
      imports: [ProviderConfigurationWizardComponent],
      providers: [
        { provide: ProvidersService, useValue: providers },
        { provide: SandboxService, useValue: { inSandbox: signal(guest) } },
      ],
    });
    const fixture = TestBed.createComponent(ProviderConfigurationWizardComponent);
    fixture.componentRef.setInput('provider', provider);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const next = () => el.querySelector<HTMLButtonElement>('[data-testid="wizard-next"]')!;
    const type = async (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
    };
    const go = async () => {
      next().click();
      await settle();
    };
    const press = async (label: string) => {
      Array.from(el.querySelectorAll('button'))
        .find((button) => button.textContent?.trim() === label)!
        .click();
      await settle();
    };
    return { el, providers, next, type, go, press };
  };

  it('asks one page at a time, says what looks wrong, and lets it through', async () => {
    const { el, providers, next, type, go } = await build();
    expect(el.textContent).toContain('You need the owner role.');
    expect(el.textContent).toContain('Press New.');
    expect(el.querySelector('#credential-secret')).toBeNull();
    expect(next().disabled).toBeTrue();

    await type('#credential-client', 'x');
    expect(el.textContent).toContain('It should look like c-1');
    expect(next().disabled).toBeFalse();
    await type('#credential-client', 'c-9');
    expect(el.textContent).toContain('Looks right');

    await go();
    await type('#credential-secret', 'c-9');
    expect(el.textContent).toContain('You already pasted this value');
    await type('#credential-secret', 's');
    await go();
    expect(el.textContent).toContain('Optional');
    expect(next().textContent).toContain('Check connection');
    await go();

    expect(providers.validateProvider).toHaveBeenCalledWith('north', {
      provider: 'north',
      type: 'fields',
      fields: { client: 'c-9', secret: 's' },
    });
    expect(el.textContent).toContain('The connection works');
    expect(el.textContent).toContain('To remove access: Delete the application.');
  });

  it('asks when the key expires once, where the first secret is', async () => {
    const { el, type, go } = await build(false, TWO_SECRETS as unknown as ProviderDefinitionDto);
    const asked = () => el.querySelector('#credential-expiry') !== null;
    expect(asked()).toBeFalse();
    await type('#credential-client', 'c-9');
    await go();
    expect(asked()).toBeTrue();
    await type('#credential-secret', 's');
    await go();
    expect(el.querySelector('#credential-group')).not.toBeNull();
    expect(asked()).toBeFalse();
  });

  it('passes on what the provider warns about a connection that works', async () => {
    const { el, providers, type, go } = await build();
    providers.validateProvider.and.resolveTo({
      success: true,
      details: { warnings: ['This key may not read prices.'] },
      availableRegions: [],
    });
    await type('#credential-client', 'c-9');
    await go();
    await type('#credential-secret', 's');
    await go();
    await go();
    expect(el.textContent).toContain('The connection works');
    expect(el.textContent).toContain('This key may not read prices.');
  });

  it('stays on the page with what the provider answered, until a value changes', async () => {
    const { el, providers, type, go } = await build();
    providers.validateProvider.and.resolveTo({ success: false, message: 'The role is missing.' });
    await type('#credential-client', 'c-9');
    await go();
    await type('#credential-secret', 's');
    await go();
    await go();
    expect(el.textContent).toContain('The role is missing.');
    expect(el.textContent).toContain('Check again');
    await type('#credential-group', 'c-9');
    expect(el.textContent).not.toContain('You already pasted');
    await type('#credential-group', 'mine');
    expect(el.textContent).not.toContain('The role is missing.');
  });

  it('takes the values of one command, and asks for what it left out', async () => {
    const { el, next, type, go, press } = await build();
    await press('One command');
    expect(next().disabled).toBeTrue();
    await type('#guide-printed', 'nothing');
    expect(el.textContent).toContain('0 of 1 values found');
    await type('#guide-printed', 'client: c-7');
    expect(el.textContent).toContain('1 of 1 values found');
    await go();
    expect(el.querySelector('#credential-secret')).not.toBeNull();
    await press('Back');
    expect(el.querySelector<HTMLInputElement>('#credential-client')!.value).toBe('c-7');
    await go();
    await type('#credential-secret', 's');
    await press('One command');
    expect(next().disabled).toBeFalse();
    await go();
    expect(el.textContent).toContain('Pick regions');
    await press('Previous');
    expect(next().disabled).toBeFalse();
  });

  it('is walked in the demo without sending anything', async () => {
    const { el, providers, go } = await build(true);
    expect(el.querySelector<HTMLInputElement>('#credential-client')!.disabled).toBeTrue();
    await go();
    await go();
    await go();
    expect(el.textContent).toContain('In the demo nothing is sent.');
    expect(providers.validateProvider).not.toHaveBeenCalled();
  });
});
