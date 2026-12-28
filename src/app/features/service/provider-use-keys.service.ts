import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ConnectScalewayObjectStorageDto,
  DnsKeyChangeDto,
  DnsKeyStatusDto,
  ObjectStorageKeyStatusDto,
  ProviderConnectionsService,
  UpdateKeyDestinationsResultDto,
} from '../../core/api';

/** The providers that take a key made for one use, beside the key of the whole account. */
export type KeyedProvider = 'hetzner' | 'scaleway';

export interface UseKeyValues {
  readonly apiKey?: string;
  readonly accessKey?: string;
  readonly secretKey?: string;
  readonly region?: string;
}

export function takesUseKeys(provider: string): provider is KeyedProvider {
  return provider === 'hetzner' || provider === 'scaleway';
}

@Injectable({ providedIn: 'root' })
export class ProviderUseKeysService {
  private readonly api = inject(ProviderConnectionsService);

  dns(provider: KeyedProvider): Observable<DnsKeyStatusDto> {
    return this.api.dnsKeyControllerStatus(provider);
  }

  connectDns(provider: KeyedProvider, values: UseKeyValues): Observable<DnsKeyChangeDto> {
    return this.api.dnsKeyControllerConnect(provider, values);
  }

  removeDns(provider: KeyedProvider): Observable<DnsKeyChangeDto> {
    return this.api.dnsKeyControllerRemove(provider);
  }

  storage(provider: KeyedProvider): Observable<ObjectStorageKeyStatusDto> {
    return provider === 'hetzner'
      ? this.api.hetznerObjectStorageConnectionControllerStatus()
      : this.api.scalewayObjectStorageConnectionControllerStatus();
  }

  connectStorage(
    provider: KeyedProvider,
    { accessKey = '', secretKey = '', region }: UseKeyValues,
  ): Observable<ObjectStorageKeyStatusDto> {
    const body = { accessKey, secretKey, ...(region ? { region } : {}) };
    return provider === 'hetzner'
      ? this.api.hetznerObjectStorageConnectionControllerConnect(body)
      : this.api.scalewayObjectStorageConnectionControllerConnect(
          body as ConnectScalewayObjectStorageDto,
        );
  }

  updateDestinations(provider: KeyedProvider): Observable<UpdateKeyDestinationsResultDto> {
    return provider === 'hetzner'
      ? this.api.hetznerObjectStorageConnectionControllerUpdateDestinations()
      : this.api.scalewayObjectStorageConnectionControllerUpdateDestinations();
  }
}
