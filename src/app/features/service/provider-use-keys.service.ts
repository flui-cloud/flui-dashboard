import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  DnsKeyChangeDto,
  DnsKeyStatusDto,
  ObjectStorageKeyFormDto,
  ObjectStorageKeyStatusDto,
  ProviderConnectionsService,
  UpdateKeyDestinationsResultDto,
} from '../../core/api';

/** The providers that take a key made for DNS alone, beside the key of the whole account. */
export type DnsKeyProvider = 'hetzner' | 'scaleway';

export type UseKeyValues = Readonly<Record<string, string>>;

export function takesDnsKey(provider: string): provider is DnsKeyProvider {
  return provider === 'hetzner' || provider === 'scaleway';
}

@Injectable({ providedIn: 'root' })
export class ProviderUseKeysService {
  private readonly api = inject(ProviderConnectionsService);

  dns(provider: DnsKeyProvider): Observable<DnsKeyStatusDto> {
    return this.api.dnsKeyControllerStatus(provider);
  }

  connectDns(provider: DnsKeyProvider, values: UseKeyValues): Observable<DnsKeyChangeDto> {
    return this.api.dnsKeyControllerConnect(provider, values);
  }

  removeDns(provider: DnsKeyProvider): Observable<DnsKeyChangeDto> {
    return this.api.dnsKeyControllerRemove(provider);
  }

  storage(provider: string): Observable<ObjectStorageKeyStatusDto> {
    return this.api.objectStorageKeyControllerStatus(provider);
  }

  /** What to ask for, where the storage can be and how its key is made. */
  storageForm(provider: string): Observable<ObjectStorageKeyFormDto> {
    return this.api.objectStorageKeyControllerForm(provider);
  }

  connectStorage(
    provider: string,
    { accessKey = '', secretKey = '', region, ...settings }: UseKeyValues,
  ): Observable<ObjectStorageKeyStatusDto> {
    return this.api.objectStorageKeyControllerConnect(provider, {
      accessKey,
      secretKey,
      ...(region ? { region } : {}),
      ...(Object.keys(settings).length ? { settings } : {}),
    });
  }

  updateDestinations(provider: string): Observable<UpdateKeyDestinationsResultDto> {
    return this.api.objectStorageKeyControllerUpdateDestinations(provider);
  }
}
