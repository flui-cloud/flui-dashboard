import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import {
  ClusterDNSZoneService,
  DNSZonesService,
  InfrastructureClustersService,
  ProviderManagementService,
} from '../../core/api';
import { DnsZonesService } from './dns-zones.service';
import { ProviderUseKeysService } from './provider-use-keys.service';

const provider = (id: string, dnsZones = true) => ({
  id,
  displayName: id.toUpperCase(),
  capabilities: { features: { dnsZones } },
});

describe('the providers whose domains can be used', () => {
  it('are those with an account connected, or with a key for DNS alone', async () => {
    const dns = jasmine.createSpy('dns').and.callFake((id: string) => {
      if (id === 'refused') return throwError(() => new Error('not for you'));
      return of({ provider: id, connected: id === 'key-only', required: id === 'wants-a-key' });
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: DNSZonesService, useValue: {} },
        { provide: ClusterDNSZoneService, useValue: {} },
        { provide: InfrastructureClustersService, useValue: {} },
        { provide: ProviderUseKeysService, useValue: { dns } },
        {
          provide: ProviderManagementService,
          useValue: {
            managementControllerGetAvailableProviders: () =>
              of([
                provider('account'),
                provider('key-only'),
                provider('neither'),
                provider('refused'),
                provider('wants-a-key'),
                provider('no-dns', false),
              ]),
            managementControllerGetUserProviderConfigurations: () =>
              of([
                { provider: 'account', status: 'active' },
                { provider: 'no-dns', status: 'active' },
                { provider: 'refused', status: 'active' },
                { provider: 'wants-a-key', status: 'active' },
              ]),
          },
        },
      ],
    });
    const zones = TestBed.inject(DnsZonesService);

    await zones.loadDnsCapableProviders();

    expect(zones.dnsCapableProviders().map(({ id }) => id)).toEqual([
      'account',
      'key-only',
      'refused',
    ]);
    expect(zones.error()).toBeNull();
  });
});
