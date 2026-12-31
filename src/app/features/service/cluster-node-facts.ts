import type { ServerArchitecture } from '../../shared/components/architecture-badge.component';
import type { InstanceWithLabels } from '../model/instance.models';

export interface ClusterNodeFacts {
  serverName?: string;
  status?: string | null;
  architecture?: ServerArchitecture | null;
}

/**
 * The provider's list tells how the machine is, and a machine is `running` well
 * before it has joined the cluster, or without ever joining it. A machine that is
 * off still says so, whatever the cluster last knew of its node.
 */
function statusOf(machine: InstanceWithLabels['status'], own?: string | null) {
  if (!own) return machine;
  const running = String(machine).toLowerCase() === 'running';
  return own !== 'ready' || running ? (own as InstanceWithLabels['status']) : machine;
}

/** What only the cluster knows of its servers, put on the provider's list of them. */
export function withNodeFacts(
  servers: readonly InstanceWithLabels[],
  nodes: readonly ClusterNodeFacts[],
): InstanceWithLabels[] {
  const byName = new Map(nodes.filter((n) => n.serverName).map((n) => [n.serverName!, n]));
  return servers.map((server) => {
    const node = byName.get(server.name) ?? byName.get(server.displayName ?? '');
    if (!node) return server;
    return {
      ...server,
      status: statusOf(server.status, node.status),
      architecture: node.architecture ?? server.architecture,
    };
  });
}
