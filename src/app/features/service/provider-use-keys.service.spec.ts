import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ProviderConnectionsService } from '../../core/api';
import { ProviderUseKeysService, takesDnsKey } from './provider-use-keys.service';

describe('the keys made for one use', () => {
  const connect = jasmine.createSpy('connect').and.returnValue(of({}));
  let keys: ProviderUseKeysService;

  beforeEach(() => {
    connect.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ProviderConnectionsService,
          useValue: { objectStorageKeyControllerConnect: connect },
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

  it('knows which providers take one for DNS', () => {
    expect(['hetzner', 'scaleway', 'acme'].filter(takesDnsKey)).toEqual(['hetzner', 'scaleway']);
  });
});
