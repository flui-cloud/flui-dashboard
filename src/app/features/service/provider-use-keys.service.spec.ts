import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ProviderConnectionsService } from '../../core/api';
import { ProviderUseKeysService } from './provider-use-keys.service';

describe('the keys made for one use', () => {
  const connect = jasmine.createSpy('connect').and.returnValue(of({}));
  const connectDns = jasmine.createSpy('connectDns').and.returnValue(of({}));
  let keys: ProviderUseKeysService;

  beforeEach(() => {
    connect.calls.reset();
    connectDns.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ProviderConnectionsService,
          useValue: {
            objectStorageKeyControllerConnect: connect,
            dnsKeyControllerConnect: connectDns,
          },
        },
      ],
    });
    keys = TestBed.inject(ProviderUseKeysService);
  });

  it('sends what is asked beside the key apart from it', () => {
    keys.connectStorage('acme', { accessKey: 'A', secretKey: 'S', region: 'east', space: 'x' });
    expect(connect).toHaveBeenCalledOnceWith('acme', {
      accessKey: 'A',
      secretKey: 'S',
      region: 'east',
      settings: { space: 'x' },
    });
  });

  it('sends the key alone where nothing else is asked', () => {
    keys.connectStorage('acme', { accessKey: 'A', secretKey: 'S' });
    expect(connect).toHaveBeenCalledOnceWith('acme', { accessKey: 'A', secretKey: 'S' });
  });

  it('sends whatever the form for DNS asked', () => {
    keys.connectDns('acme', { project: 'shop', token: 'T' }).subscribe();
    expect(connectDns).toHaveBeenCalledOnceWith('acme', {
      fields: { project: 'shop', token: 'T' },
    });
    keys.connectDns('hetzner', { apiKey: 'K' }).subscribe();
    expect(connectDns).toHaveBeenCalledWith('hetzner', { apiKey: 'K', fields: { apiKey: 'K' } });
  });
});
