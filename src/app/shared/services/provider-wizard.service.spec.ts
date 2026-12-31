import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { AccessManagementService, ProviderManagementService } from '../../core/api';
import { ProviderWizardService } from './provider-wizard.service';

describe('ProviderWizardService', () => {
  function setup(chosen: string[] = [], backend = 'managed-api') {
    const answers: Subject<unknown[]>[] = [];
    const api = {
      managementControllerGetAvailableProviders: () =>
        of([{ id: 'vultr', capabilities: { firewall: { backend } } }]),
      managementControllerGetProviderRegions: () =>
        of([
          { id: 'fra', name: 'Frankfurt' },
          { id: 'ams', name: 'Amsterdam' },
        ]),
      managementControllerGetUserProviderConfigurations: () =>
        of([{ provider: 'vultr', status: 'active', enabledRegions: chosen }]),
      managementControllerGetProviderNodeSizes: jasmine.createSpy().and.callFake(() => {
        const answer = new Subject<unknown[]>();
        answers.push(answer);
        return answer;
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ProviderManagementService, useValue: api },
        { provide: AccessManagementService, useValue: {} },
      ],
    });
    const wizard = TestBed.inject(ProviderWizardService);
    const settle = () => new Promise((done) => setTimeout(done));
    return { wizard, answers, settle, sizes: api.managementControllerGetProviderNodeSizes };
  }

  it('reads the sizes once for everyone who asks at the same time', async () => {
    const { wizard, answers, settle, sizes } = setup();
    const both = [
      wizard.loadServerTypesAllRegions('vultr'),
      wizard.loadServerTypesAllRegions('vultr'),
    ];
    await settle();
    expect(sizes).toHaveBeenCalledTimes(1);
    answers[0].next([]);
    answers[0].complete();
    expect((await Promise.all(both)).map((regions) => regions[0].id)).toEqual(['fra', 'fra']);
  });

  it('offers only the regions chosen for the provider', async () => {
    const { wizard, answers, settle } = setup(['ams']);
    const read = wizard.loadServerTypesAllRegions('vultr');
    await settle();
    answers[0].next([]);
    answers[0].complete();
    await read;
    expect(wizard.offeredRegions('vultr').map((region) => region.id)).toEqual(['ams']);
    wizard.chooseRegions('vultr', ['fra']);
    expect(wizard.offeredRegions('vultr').map((region) => region.id)).toEqual(['fra']);
  });

  it('asks again after a failure', async () => {
    const { wizard, answers, settle, sizes } = setup();
    const first = wizard.loadServerTypesAllRegions('vultr');
    await settle();
    answers[0].error(new Error('busy'));
    await expectAsync(first).toBeRejected();
    void wizard.loadServerTypesAllRegions('vultr');
    await settle();
    expect(sizes).toHaveBeenCalledTimes(2);
  });

  it('counts a server as closed where Flui builds the firewall, and says when it has no price', async () => {
    for (const [backend, closed] of [
      ['host-nftables', true],
      ['managed-api', false],
    ] as const) {
      TestBed.resetTestingModule();
      const { wizard, answers, settle } = setup([], backend);
      const read = wizard.loadServerTypesAllRegions('vultr');
      await settle();
      const size = (id: string, memory: number) => ({
        id,
        name: id,
        cores: 2,
        memory,
        managedFirewall: false,
        prices: [],
        availability: [{ location: 'fra', available: true }],
      });
      answers[0].next([size('2c-8g', 8), size('2c-4g', 4)]);
      answers[0].complete();
      await read;
      const sizes = wizard.serverTypesData()['vultr:fra'];
      expect(sizes.map(({ id, unpriced }) => [id, unpriced])).toEqual([
        ['2c-4g', true],
        ['2c-8g', true],
      ]);
      expect(sizes.every((one) => one.managedFirewall === closed)).toBeTrue();
    }
  });

  it('puts a size without a whole price last, and never shows the part it knows', async () => {
    const { wizard, answers, settle } = setup([]);
    const read = wizard.loadServerTypesAllRegions('vultr');
    await settle();
    const size = (id: string, hourly: string, extras: object) => ({
      id,
      name: id,
      cores: 2,
      memory: 4,
      disk: 40,
      prices: [
        {
          location: 'fra',
          priceHourly: { net: hourly, gross: hourly },
          priceMonthly: { net: '', gross: '' },
          extras,
        },
      ],
      availability: [{ location: 'fra', available: true }],
    });
    const perGb = { net: '0.1', gross: '0.1' };
    answers[0].next([
      size('unread', '0.001', { address: null }),
      size('small-with-a-disk', '0.01', { diskPerGb: perGb }),
      size('whole', '0.012', {}),
    ]);
    answers[0].complete();
    await read;
    expect(
      wizard.serverTypesData()['vultr:fra'].map(({ id, unpriced }) => [id, !!unpriced]),
    ).toEqual([
      ['whole', false],
      ['small-with-a-disk', false],
      ['unread', true],
    ]);
  });
});
