import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { AccessManagementService, ProviderManagementService } from '../../core/api';
import { ProviderWizardService } from './provider-wizard.service';

describe('ProviderWizardService', () => {
  function setup(chosen: string[] = []) {
    const answers: Subject<unknown[]>[] = [];
    const api = {
      managementControllerGetAvailableProviders: () => of([]),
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
});
