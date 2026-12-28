import { ClusterInfo, ClusterStatus, isControlClusterType } from '../../model/cluster.models';

/** Never the one of the stack, nor the one Flui runs on. */
export const forkClusters = (
  clusters: readonly ClusterInfo[],
  stackClusterId: string | null | undefined,
): ClusterInfo[] =>
  clusters.filter(
    ({ id, status, clusterType }) =>
      status === ClusterStatus.ACTIVE &&
      id !== stackClusterId &&
      !isControlClusterType(clusterType),
  );
