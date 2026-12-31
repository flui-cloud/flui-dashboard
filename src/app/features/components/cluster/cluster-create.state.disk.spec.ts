import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ClusterService } from '../../service/cluster.service';
import { DnsZonesService } from '../../service/dns-zones.service';
import { PricingService } from '../../../shared/services/pricing.service';
import { ProviderWizardService } from '../../../shared/services/provider-wizard.service';
import { ClusterCreateState } from './cluster-create.state';

function stateWith(
  disk: number,
  smallestDisk?: number,
  smallestVolumeGb?: number,
): ClusterCreateState {
  TestBed.configureTestingModule({
    providers: [
      FormBuilder,
      { provide: ClusterService, useValue: { clusters: () => [] } },
      { provide: DnsZonesService, useValue: { zones: () => [] } },
      { provide: PricingService, useValue: {} },
      {
        provide: ProviderWizardService,
        useValue: {
          getProviderDefinition: () => ({ capabilities: { smallestVolumeGb } }),
          serverTypesData: () => ({
            'acme:north': [{ id: 'small', storageType: 'network', disk, smallestDisk }],
          }),
        },
      },
    ],
  });
  const state = TestBed.runInInjectionContext(() => new ClusterCreateState());
  state.selectedProvider.set('acme');
  state.selectedRegion.set('north');
  state.selectedServerTypeId.set('small');
  return state;
}

describe('the boot disk of a new cluster', () => {
  it('starts from the size the provider suggests, which the review shows', () => {
    expect(stateWith(40).diskSizeGb()).toBe(40);
  });

  it('starts small where the provider suggests none', () => {
    expect(stateWith(0).diskSizeGb()).toBe(20);
  });

  it('is never less than the provider makes', () => {
    const state = stateWith(30, 30);
    state.setDiskSizeGb(20);
    expect(state.smallestDiskGb()).toBe(30);
    expect(state.diskSizeGb()).toBe(30);
  });

  it('is the one a person picks', () => {
    const state = stateWith(40);
    state.setDiskSizeGb(80);
    expect(state.diskSizeGb()).toBe(80);
  });
});

describe('the shared disk of a new cluster', () => {
  it('starts from 20 GB, or from the smallest the provider makes', () => {
    expect(stateWith(40).sharedStorageVolumeSizeGb()).toBe(20);
    TestBed.resetTestingModule();
    expect(stateWith(40, 0, 50).sharedStorageVolumeSizeGb()).toBe(50);
  });

  it('is never less than that', () => {
    const state = stateWith(40, 0, 50);
    state.setSharedStorageVolumeSizeGb(20);
    expect(state.sharedStorageVolumeSizeGb()).toBe(50);
    state.setSharedStorageVolumeSizeGb(80);
    expect(state.sharedStorageVolumeSizeGb()).toBe(80);
  });
});
