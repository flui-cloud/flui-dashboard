import { HttpErrorResponse } from '@angular/common/http';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { DnsKeyChangeDto, ObjectStorageKeyStatusDto } from '../../../core/api';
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

describe('a key made for one use', () => {
  let api: jasmine.SpyObj<ProviderUseKeysService>;
  let confirm: jasmine.Spy;
  let fixture: ComponentFixture<unknown>;
  const host = () => fixture.nativeElement as HTMLElement;
  const text = () => (host().textContent ?? '').replace(/\s+/g, ' ');
  const at = (id: string) => host().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);

  async function settle(): Promise<void> {
    await fixture.whenStable();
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
    provider: 'hetzner' | 'scaleway' = 'scaleway',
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
    fixture.detectChanges();
    await settle();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<ProviderUseKeysService>('keys', [
      'dns',
      'connectDns',
      'removeDns',
      'storage',
      'connectStorage',
      'updateDestinations',
    ]);
    api.storage.and.returnValue(of(storage()));
    api.dns.and.returnValue(of(dns()));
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
    it('asks Hetzner for a token and Scaleway for a pair', async () => {
      await render(ProviderDnsKeyPanel, 'hetzner');
      await press('dns-key-connect');
      expect(host().querySelector('#dns-apiKey')).not.toBeNull();
      expect(host().querySelector('#dns-accessKey')).toBeNull();
      fixture.destroy();
      TestBed.resetTestingModule();
      await render(ProviderDnsKeyPanel, 'scaleway');
      await press('dns-key-connect');
      expect(host().querySelector('#dns-accessKey')).not.toBeNull();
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
