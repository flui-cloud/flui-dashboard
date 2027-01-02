import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  DnsKeyChangeDto,
  DnsKeyFormDto,
  DnsKeyStatusDto,
  ObjectStorageKeyFormDto,
  ObjectStorageKeyStatusDto,
  ProviderConnectionsService,
  UpdateKeyDestinationsResultDto,
} from '../../core/api';

export type UseKeyValues = Readonly<Record<string, string>>;

/** An installation from before the forms reads these beside the others. */
const NAMED_FIELDS = new Set(['apiKey', 'accessKey', 'secretKey']);

@Injectable({ providedIn: 'root' })
export class ProviderUseKeysService {
  private readonly api = inject(ProviderConnectionsService);

  dns(provider: string): Observable<DnsKeyStatusDto> {
    return this.api.dnsKeyControllerStatus(provider);
  }

  /** What to ask for, and how the key is made at the provider. */
  dnsForm(provider: string): Observable<DnsKeyFormDto> {
    return this.api.dnsKeyControllerForm(provider);
  }

  connectDns(provider: string, fields: UseKeyValues): Observable<DnsKeyChangeDto> {
    const named = Object.entries(fields).filter(([key]) => NAMED_FIELDS.has(key));
    return this.api.dnsKeyControllerConnect(provider, { ...Object.fromEntries(named), fields });
  }

  removeDns(provider: string): Observable<DnsKeyChangeDto> {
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
