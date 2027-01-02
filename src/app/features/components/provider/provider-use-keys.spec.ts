import { Clipboard } from '@angular/cdk/clipboard';
import { HttpErrorResponse } from '@angular/common/http';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import {
  DnsKeyChangeDto,
  DnsKeyFormDto,
  ObjectStorageKeyFormDto,
  ObjectStorageKeyStatusDto,
} from '../../../core/api';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { ProviderUseKeysService } from '../../service/provider-use-keys.service';
import { ProviderDnsKeyPanel } from './provider-dns-key-panel';
import { ProviderStorageKeyPanel } from './provider-storage-key-panel';
import { databaseSentence, useKeyErrorText, wordsForAPerson } from './provider-use-keys';

const refusal = (status: number, message?: string) =>
  new HttpErrorResponse({ status, error: message ? { message } : null });

const counts = { storage: 0, account: 0, previous: 0, own: 0, databases: 0 };

const storage = (over: Partial<ObjectStorageKeyStatusDto> = {}): ObjectStorageKeyStatusDto => ({
  connected: true,
  source: 'storage',
  counts,
  destinations: [],
  databases: [],
  ...over,
});

const dns = (over: Partial<DnsKeyChangeDto> = {}): DnsKeyChangeDto =>
  ({
    provider: 'hetzner',
    connected: false,
    source: 'account',
    staleClusters: 0,
    clusters: [],
    ...over,
  }) as DnsKeyChangeDto;

const PAIR = [
  { key: 'accessKey', label: 'Access key ID', hint: '', secret: false, required: true },
  { key: 'secretKey', label: 'Secret key', hint: '', secret: true, required: true },
];

const FORM: ObjectStorageKeyFormDto = {
  provider: 'hetzner',
  name: 'Hetzner',
  fields: PAIR,
  regions: [
    { id: 'hel1', name: 'Helsinki' },
    { id: 'nbg1', name: 'Nuremberg' },
  ],
  defaultRegion: 'nbg1',
};

const TOKEN_FORM: DnsKeyFormDto = {
  provider: 'hetzner',
  name: 'Hetzner',
  fields: [{ key: 'apiKey', label: 'API token', hint: '', secret: true, required: true }],
};

const GUIDED = {
  ...FORM,
  provider: 'acme',
  name: 'Acme Boxes',
  regions: [
    { id: 'east', name: 'East', price: '0.025 USD per GB a month', optIn: true },
    { id: 'west', name: 'West' },
  ],
  defaultRegion: 'west',
  guide: {
    needs: 'You need an account.',
    steps: [
      {
        title: 'Create its key',
        why: 'To keep it apart.',
        do: [{ text: 'Put this there:', paste: '{"only":"backups"}' }],
        fields: ['accessKey', 'secretKey'],
      },
    ],
    command: {
      does: 'It creates a user.',
      run: 'acme make-key',
      finds: { accessKey: 'id=(\\w+)', secretKey: 'secret=(\\w+)' },
    },
  },
} as unknown as ObjectStorageKeyFormDto;

describe('a key made for one use', () => {
  let api: jasmine.SpyObj<ProviderUseKeysService>;
  let confirm: jasmine.Spy;
  let fixture: ComponentFixture<unknown>;
  const host = () => fixture.nativeElement as HTMLElement;
  const text = () => (host().textContent ?? '').replace(/\s+/g, ' ');
  const at = (id: string) => host().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  async function press(id: string): Promise<void> {
    at(id)!.click();
    await settle();
  }

  async function type(id: string, value: string): Promise<void> {
    const input = host().querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  }

  async function submit(): Promise<void> {
    host().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  }

  async function render(
    panel: Type<unknown>,
    provider = 'scaleway',
    canChange = true,
  ): Promise<void> {
    TestBed.configureTestingModule({
      imports: [panel],
      providers: [
        { provide: ProviderUseKeysService, useValue: api },
        { provide: ConfirmService, useValue: { confirm } },
      ],
    });
    fixture = TestBed.createComponent(panel);
    fixture.componentRef.setInput('provider', provider);
    fixture.componentRef.setInput('canChange', canChange);
    fixture.componentRef.setInput('providerName', 'Acme Cloud');
    fixture.detectChanges();
    await settle();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<ProviderUseKeysService>('keys', [
      'dns',
      'dnsForm',
      'connectDns',
      'removeDns',
      'storage',
      'storageForm',
      'connectStorage',
      'updateDestinations',
    ]);
    api.storage.and.returnValue(of(storage()));
    api.storageForm.and.returnValue(of(FORM));
    api.dns.and.returnValue(of(dns()));
    api.dnsForm.and.returnValue(of(TOKEN_FORM));
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
  });

  it('leaves out the sentences that name a command', () => {
    expect(
      wordsForAPerson(
        'A copy is kept on every cluster. Connect a key with `flui provider connect hetzner --for dns`. Do not revoke it.',
      ),
    ).toBe('A copy is kept on every cluster. Do not revoke it.');
  });

  it('says how long a database keeps the old key', () => {
    expect(databaseSentence({ policyId: 'p', name: 'shop', enabled: false })).toContain('paused');
    expect(databaseSentence({ policyId: 'p', name: 'shop', enabled: true })).toContain(
      'next successful backup',
    );
  });

  it('does not call an unanswered change a failure', () => {
    expect(useKeyErrorText(refusal(504))).toContain('may still be working');
    expect(useKeyErrorText(refusal(400, 'This key cannot create a bucket.'))).toBe(
      'This key cannot create a bucket.',
    );
  });

  for (const panel of [ProviderStorageKeyPanel, ProviderDnsKeyPanel]) {
    it(`shows nothing on an API that does not know it (${panel.name})`, async () => {
      api.storage.and.returnValue(throwError(() => refusal(404)));
      api.dns.and.returnValue(throwError(() => refusal(404)));
      await render(panel);
      expect(text().trim()).toBe('');
    });

    it(`says when it could not be read, and reads again (${panel.name})`, async () => {
      api.storage.and.returnValue(throwError(() => refusal(500)));
      api.dns.and.returnValue(throwError(() => refusal(500)));
      await render(panel);
      expect(text()).toContain('could not be read');
      api.storage.and.returnValue(of(storage()));
      api.dns.and.returnValue(of(dns({ connected: true, source: 'dns' })));
      host().querySelector('button')!.click();
      await settle();
      expect(text()).toContain('Uses its own key');
    });

    it(`offers no change to somebody who may only look (${panel.name})`, async () => {
      api.storage.and.returnValue(of(storage({ counts: { ...counts, previous: 1 } })));
      await render(panel, 'scaleway', false);
      expect(host().querySelector('button')).toBeNull();
    });
  }

  describe('for backups', () => {
    const outdated = storage({
      counts: { ...counts, storage: 1, account: 1, previous: 1 },
      destinations: [
        { id: 'a', name: 'Nightly', bucket: 'b-1', key: 'account' },
        { id: 'b', name: 'Weekly', bucket: 'b-2', key: 'previous' },
      ],
    });

    it('warns against revoking the old key while destinations hold it, and updates them', async () => {
      api.storage.and.returnValue(of(outdated));
      api.updateDestinations.and.returnValue(
        of({
          updated: [{ id: 'a', name: 'Nightly', bucket: 'b-1', key: 'storage' as const }],
          refused: [
            {
              id: 'b',
              name: 'Weekly',
              bucket: 'b-2',
              key: 'previous' as const,
              reason: 'Access denied',
            },
          ],
          databases: [],
          note: '',
        }),
      );
      await render(ProviderStorageKeyPanel);
      expect(text()).toContain('2 backup destinations still hold an older key');
      expect(text()).toContain('Do not revoke the old key');
      await press('storage-key-update');
      expect(api.updateDestinations).toHaveBeenCalledWith('scaleway');
      expect(text()).toContain('1 destination updated.');
      expect(text()).toContain('Weekly: Access denied');
      expect(api.storage).toHaveBeenCalledTimes(2);
    });

    it('keeps the warning while a database holds the old key', async () => {
      api.storage.and.returnValue(
        of(
          storage({
            counts: { ...counts, storage: 1, databases: 1 },
            databases: [{ policyId: 'p', name: 'shop-db', enabled: false }],
          }),
        ),
      );
      await render(ProviderStorageKeyPanel);
      expect(at('storage-key-outdated')).toBeNull();
      expect(at('storage-key-databases')!.textContent).toContain('Do not revoke the old key yet');
      expect(text()).toContain('shop-db: until its paused backups are resumed');
    });

    it('gives numbers to somebody who is not shown the names', async () => {
      api.storage.and.returnValue(
        of({ connected: true, source: 'storage', counts: { ...counts, databases: 2 } }),
      );
      await render(ProviderStorageKeyPanel, 'scaleway', false);
      expect(text()).toContain('2 databases hold it until their next successful backup');
    });

    it('does not call the account key outdated while it is the one in use', async () => {
      api.storage.and.returnValue(
        of(storage({ connected: false, source: 'account', counts: { ...counts, account: 3 } })),
      );
      await render(ProviderStorageKeyPanel);
      expect(at('storage-key-outdated')).toBeNull();
      expect(text()).toContain('Uses the account key');
    });

    it('keeps what was typed when the key is refused', async () => {
      api.connectStorage.and.returnValue(throwError(() => refusal(400, 'It cannot write.')));
      await render(ProviderStorageKeyPanel, 'hetzner');
      await press('storage-key-connect');
      await type('storage-accessKey', ' KEY ');
      await type('storage-secretKey', 'secret');
      await submit();
      expect(api.connectStorage).toHaveBeenCalledWith('hetzner', {
        accessKey: 'KEY',
        secretKey: 'secret',
        region: 'nbg1',
      });
      expect(text()).toContain('It cannot write.');
      expect(host().querySelector<HTMLInputElement>('#storage-secretKey')!.value).toBe('secret');
    });

    it('says why the form could not be read, and asks for nothing', async () => {
      api.storageForm.and.returnValue(throwError(() => refusal(500)));
      await render(ProviderStorageKeyPanel);
      await press('storage-key-connect');
      expect(text()).toContain('The key could not be asked for');
      expect(host().querySelector('form')).toBeNull();
    });

    it('says where new backups are kept', async () => {
      api.storage.and.returnValue(of(storage({ region: 'east' })));
      await render(ProviderStorageKeyPanel, 'acme');
      expect(text()).toContain('Uses its own key, in east');
    });

    it('takes the key from what one command printed, and sends it with the place', async () => {
      api.storageForm.and.returnValue(of(GUIDED));
      api.connectStorage.and.returnValue(of(storage({ region: 'east' })));
      await render(ProviderStorageKeyPanel, 'acme');
      await press('storage-key-connect');
      expect(text()).toContain('You need an account.');
      expect(at('guide-command')!.textContent).toContain('acme make-key');
      const place = host().querySelector<HTMLSelectElement>('#storage-region')!;
      expect([...place.options].map((o) => o.textContent!.trim())).toEqual([
        'West (west)',
        'East, 0.025 USD per GB a month',
      ]);
      expect(place.value).toBe('west');
      place.value = 'east';
      place.dispatchEvent(new Event('change'));
      await settle();
      expect(text()).toContain('Region east. List price before tax');
      expect(text()).toContain('Turn this region on in your account first.');
      const printed = host().querySelector<HTMLTextAreaElement>('#guide-printed')!;
      printed.value = 'id=KEY\nsecret=hidden';
      printed.dispatchEvent(new Event('input'));
      await settle();
      expect(at('wizard-next')!.textContent).toContain('Connect');
      await press('wizard-next');
      expect(api.connectStorage).toHaveBeenCalledOnceWith('acme', {
        accessKey: 'KEY',
        secretKey: 'hidden',
        region: 'east',
      });
      expect(at('storage-key-guide')).toBeNull();
    });

    it('offers a text to paste with a button that copies it', async () => {
      api.storageForm.and.returnValue(of(GUIDED));
      await render(ProviderStorageKeyPanel, 'acme');
      const copy = spyOn(TestBed.inject(Clipboard), 'copy').and.returnValue(true);
      await press('storage-key-connect');
      const named = (name: string) =>
        [...host().querySelectorAll('button')].find((b) => b.textContent!.trim() === name)!;
      named('Step by step').click();
      await settle();
      named('Copy').click();
      await settle();
      expect(copy).toHaveBeenCalledOnceWith('{"only":"backups"}');
      expect(named('Copied')).toBeDefined();
    });

    it('shows what the provider said, and keeps the values', async () => {
      api.storageForm.and.returnValue(of(GUIDED));
      api.connectStorage.and.returnValue(throwError(() => refusal(400, 'It cannot write.')));
      await render(ProviderStorageKeyPanel, 'acme');
      await press('storage-key-connect');
      const printed = host().querySelector<HTMLTextAreaElement>('#guide-printed')!;
      printed.value = 'id=KEY\nsecret=hidden';
      printed.dispatchEvent(new Event('input'));
      await settle();
      await press('wizard-next');
      expect(text()).toContain('It cannot write.');
      expect(printed.value).toContain('id=KEY');
    });

    describe('that the provider does not know yet', () => {
      let later: (() => void)[];
      const tooNew = () =>
        new HttpErrorResponse({
          status: 400,
          error: { message: 'Not known.', code: 'STORAGE_KEY_NOT_ACCEPTED_YET' },
        });

      async function tenSecondsOn(): Promise<void> {
        later.splice(0).forEach((next) => next());
        await settle();
      }

      async function sendKey(): Promise<void> {
        await press('storage-key-connect');
        const printed = host().querySelector<HTMLTextAreaElement>('#guide-printed')!;
        printed.value = 'id=KEY\nsecret=hidden';
        printed.dispatchEvent(new Event('input'));
        await settle();
        await press('wizard-next');
      }

      beforeEach(async () => {
        later = [];
        const real = window.setTimeout.bind(window);
        spyOn(window, 'setTimeout').and.callFake(((next: () => void, ms?: number) =>
          ms === 10_000 ? later.push(next) : real(next, ms)) as typeof window.setTimeout);
        api.storageForm.and.returnValue(of({ ...GUIDED, settlesInSeconds: 480 }));
        api.connectStorage.and.returnValue(throwError(tooNew));
        await render(ProviderStorageKeyPanel, 'acme');
        await sendKey();
      });

      it('sends it again until it is taken', async () => {
        expect(text()).toContain('has not accepted the key yet');
        expect(text()).toContain('up to 8 minutes');
        expect(text()).toContain('If the key is not new, cancel and check it.');
        expect(text()).not.toContain('Not known.');
        await tenSecondsOn();
        expect(api.connectStorage).toHaveBeenCalledTimes(2);
        api.connectStorage.and.returnValue(of(storage()));
        await tenSecondsOn();
        expect(at('storage-key-guide')).toBeNull();
        expect(later).toEqual([]);
      });

      it('stops once the time is over, and says what was wrong', async () => {
        const now = Date.now();
        spyOn(Date, 'now').and.returnValue(now + 481_000);
        await tenSecondsOn();
        expect(text()).toContain('Not known.');
        expect(later).toEqual([]);
      });

      it('does not send a cancelled key again, even with the form open once more', async () => {
        [...host().querySelectorAll('button')]
          .find((b) => b.textContent!.trim() === 'Cancel')!
          .click();
        await settle();
        await press('storage-key-connect');
        await tenSecondsOn();
        expect(api.connectStorage).toHaveBeenCalledTimes(1);
        expect(text()).not.toContain('has not accepted the key yet');
      });
    });

    it('sends a key once while it is being tried', async () => {
      const answer = new Subject<ObjectStorageKeyStatusDto>();
      api.connectStorage.and.returnValue(answer);
      await render(ProviderStorageKeyPanel);
      await press('storage-key-connect');
      await type('storage-accessKey', 'KEY');
      await type('storage-secretKey', 'secret');
      await submit();
      await submit();
      expect(api.connectStorage).toHaveBeenCalledTimes(1);
      expect(text()).toContain('This can take a few minutes');
      answer.next(outdated);
      answer.complete();
      await settle();
      expect(host().querySelector('form')).toBeNull();
      expect(at('storage-key-outdated')).not.toBeNull();
    });
  });

  describe('for DNS', () => {
    it('asks for what the provider asks', async () => {
      await render(ProviderDnsKeyPanel, 'hetzner');
      await press('dns-key-connect');
      expect(host().querySelector('#dns-apiKey')).not.toBeNull();
      expect(host().querySelector('#dns-accessKey')).toBeNull();
      expect(at('dns-key-guide')).toBeNull();
    });

    it('leads to the key where there are steps to make it, without asking for a place', async () => {
      const { provider, name, fields, guide } = GUIDED;
      api.dnsForm.and.returnValue(of({ provider, name, fields, guide, settlesInSeconds: 20 }));
      api.connectDns.and.returnValue(of(dns({ connected: true, source: 'dns' })));
      await render(ProviderDnsKeyPanel, 'acme');
      await press('dns-key-connect');
      expect(at('dns-key-guide')!.textContent).toContain('Connect Acme Boxes');
      expect(host().querySelector('#storage-region')).toBeNull();
      const printed = host().querySelector<HTMLTextAreaElement>('#guide-printed')!;
      printed.value = 'id=KEY\nsecret=hidden';
      printed.dispatchEvent(new Event('input'));
      await settle();
      await press('wizard-next');
      expect(api.connectDns).toHaveBeenCalledOnceWith('acme', {
        accessKey: 'KEY',
        secretKey: 'hidden',
      });
      expect(at('dns-key-guide')).toBeNull();
      expect(text()).toContain('Uses its own key');
    });

    it('says when the account alone opens no domains', async () => {
      api.dns.and.returnValue(of(dns({ connected: false, source: null, required: true })));
      await render(ProviderDnsKeyPanel, 'acme');
      expect(text()).toContain('Needs a key of its own');
    });

    it('gives a value of several lines the room it needs', async () => {
      const { provider, name, fields, guide } = GUIDED;
      const long = fields.map((field) => ({ ...field, format: 'pem' as const }));
      const { command: _, ...steps } = guide as { command?: object };
      api.dnsForm.and.returnValue(of({ provider, name, fields: long, guide: steps }));
      await render(ProviderDnsKeyPanel, 'acme');
      await press('dns-key-connect');
      for (let n = 0; n < 5 && !host().querySelector('textarea'); n++) await press('wizard-next');
      expect(host().querySelector('textarea')).not.toBeNull();
    });

    it('says why the form could not be read, and asks for nothing', async () => {
      api.dnsForm.and.returnValue(throwError(() => refusal(500)));
      await render(ProviderDnsKeyPanel, 'acme');
      await press('dns-key-connect');
      expect(text()).toContain('The key could not be asked for');
      expect(host().querySelector('form')).toBeNull();
    });

    it('says how the change went on each cluster', async () => {
      api.connectDns.and.returnValue(
        of(
          dns({
            connected: true,
            source: 'dns',
            staleClusters: 1,
            warning: 'Do not revoke the old key before then.',
            note: 'Flui uses no zones yet.',
            clusters: [
              { id: '1', name: 'eu-1', state: 'updated' },
              { id: '2', name: 'eu-2', state: 'failed', error: 'no answer' },
            ],
          }),
        ),
      );
      await render(ProviderDnsKeyPanel, 'hetzner');
      await press('dns-key-connect');
      await type('dns-apiKey', 'token');
      await submit();
      expect(api.connectDns).toHaveBeenCalledWith('hetzner', { apiKey: 'token' });
      expect(text()).toContain('Uses the new key');
      expect(text()).toMatch(/Still holds the old key ?no answer/);
      expect(text()).toContain('Do not revoke the old key');
      expect(text()).toContain('Flui uses no zones yet.');
    });

    it('removes the key once confirmed, and says why it could not', async () => {
      api.dns.and.returnValue(of(dns({ connected: true, source: 'dns' })));
      api.removeDns.and.returnValue(
        throwError(() => refusal(400, 'The account key does not see example.test.')),
      );
      confirm.and.resolveTo(false);
      await render(ProviderDnsKeyPanel, 'hetzner');
      await press('dns-key-remove');
      expect(api.removeDns).not.toHaveBeenCalled();
      confirm.and.resolveTo(true);
      await press('dns-key-remove');
      expect(text()).toContain('The account key does not see example.test.');
      expect(text()).toContain('Uses its own key');
    });
  });
});
