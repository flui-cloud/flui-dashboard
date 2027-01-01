import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CreateClusterDto } from '../../core/api/model/createClusterDto';
import { NameServersChoice } from '../model/name-servers.models';
import { AppConfigService } from '../../core/services/app-config.service';

export const OWN_SERVER_PROVIDER = 'byos';

export interface OwnServerInstallCommand {
  command: string;
  /** The same command wrapped in `ssh root@<host> '…'`, run from the person's own computer. */
  remoteCommand: string | null;
  expiresAt: string;
  host: string | null;
  serverName: string;
}

export interface OwnServerUninstallCommand {
  /** Runs the script through sudo; `rootCommand` is the same line for a root shell. */
  command: string;
  rootCommand: string;
  script: string;
}

export interface OwnServerClusterCreated {
  operationId: string;
  clusterId: string;
}

/** A workload cluster on a server the person already has, at any provider or of their own. */
@Injectable({ providedIn: 'root' })
export class OwnServerClusterService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private get base(): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/infrastructure/clusters`;
  }

  async create(
    name: string,
    host: string,
    nameServers?: NameServersChoice,
  ): Promise<OwnServerClusterCreated> {
    const body: CreateClusterDto = {
      name: name.trim(),
      provider: CreateClusterDto.ProviderEnum.Byos,
      region: OWN_SERVER_PROVIDER,
      nodeSize: OWN_SERVER_PROVIDER,
      workerCount: 0,
      sharedStorageEnabled: false,
      metadata: { byos: { host: host.trim() } },
      nameServers,
    };
    const created = await firstValueFrom(
      this.http.post<{ operation_id: string; cluster_id: string }>(this.base, body),
    );
    return { operationId: created.operation_id, clusterId: created.cluster_id };
  }

  /** The line that gives a server back by hand: the same script the cluster deletion runs. */
  uninstallCommand(): Promise<OwnServerUninstallCommand> {
    return firstValueFrom(
      this.http.get<OwnServerUninstallCommand>(
        `${this.appConfig.apiBaseUrl}/api/v1/infrastructure/own-servers/uninstall-command`,
      ),
    );
  }

  /** Each call issues a new single-use command, valid for an hour. */
  installCommand(clusterId: string): Promise<OwnServerInstallCommand> {
    return firstValueFrom(
      this.http.post<OwnServerInstallCommand>(
        `${this.base}/${encodeURIComponent(clusterId)}/byos-master/install-command`,
        {},
      ),
    );
  }
}
