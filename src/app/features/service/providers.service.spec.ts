import { of, throwError } from 'rxjs';
import { ProviderConfigurationDto, ProviderManagementService } from '../../core/api';
import { ProvidersService } from './providers.service';

describe('disconnecting a provider', () => {
  const connected = { id: 'c-1', provider: 'vultr' } as unknown as ProviderConfigurationDto;
  let api: jasmine.SpyObj<ProviderManagementService>;
  let providers: ProvidersService;

  beforeEach(async () => {
    api = jasmine.createSpyObj('api', [
      'managementControllerConfigureProvider',
      'managementControllerRemoveProviderConfiguration',
    ]);
    api.managementControllerConfigureProvider.and.returnValue(of(connected) as never);
    providers = new ProvidersService(api);
    await providers.configureProvider('vultr', {
      credentials: {} as never,
      enabledRegions: [],
    });
  });

  it('names the connection to the API, and drops the provider once it is gone', async () => {
    api.managementControllerRemoveProviderConfiguration.and.returnValue(of(null) as never);
    await providers.removeProvider(connected);
    expect(api.managementControllerRemoveProviderConfiguration).toHaveBeenCalledOnceWith('c-1');
    expect(providers.configuredProviders()).toEqual([]);
  });

  it('still shows it connected when the API refuses', async () => {
    api.managementControllerRemoveProviderConfiguration.and.returnValue(
      throwError(() => new Error('still needed')) as never,
    );
    await expectAsync(providers.removeProvider(connected)).toBeRejectedWithError('still needed');
    expect(providers.configuredProviders()).toEqual([connected]);
  });
});
