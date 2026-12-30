import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ClusterService } from '../../service/cluster.service';
import { DnsZonesService } from '../../service/dns-zones.service';
import { PricingService } from '../../../shared/services/pricing.service';
import { ProviderWizardService } from '../../../shared/services/provider-wizard.service';
import { ClusterCreateState } from './cluster-create.state';

function stateOn(capabilities: object): ClusterCreateState {
  TestBed.configureTestingModule({
    providers: [
      FormBuilder,
      { provide: ClusterService, useValue: { clusters: () => [] } },
      { provide: DnsZonesService, useValue: { zones: () => [] } },
      { provide: PricingService, useValue: {} },
      {
        provide: ProviderWizardService,
        useValue: { getProviderDefinition: () => ({ capabilities }) },
      },
    ],
  });
  const state = TestBed.runInInjectionContext(() => new ClusterCreateState());
  state.selectedProvider.set('acme');
  return state;
}

describe('the network of a new cluster', () => {
  const own = { vnetRequired: true, vnetTopology: { zones: [] } };

  it('comes with the cluster unless a person wants to choose', () => {
    const state = stateOn(own);
    expect(state.networkComesWithCluster()).toBeTrue();
    expect(state.isNetworkStepValid()).toBeTrue();
    state.fluiBuildsNetwork.set(false);
    expect(state.isNetworkStepValid()).toBeFalse();
  });

  it('is asked for where neither Flui nor the provider can make one', () => {
    const state = stateOn({ vnetRequired: true });
    expect(state.networkComesWithCluster()).toBeFalse();
    expect(state.isNetworkStepValid()).toBeFalse();
  });

  it('is the one Flui builds on machines that share nothing', () => {
    const state = stateOn({ ...own, supportsFluiManagedVNet: true });
    expect(state.canCreateNetwork()).toBeFalse();
    expect(state.networkComesWithCluster()).toBeTrue();
  });
});
