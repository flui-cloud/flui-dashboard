import { ClusterInfo } from '../../features/model/cluster.models';
import { CLUSTER_STATUS } from '../../features/components/dashboard/home-state';

const CALLS_FOR_A_LOOK = new Set(['danger', 'warn']);

export interface ClustersNow {
  readonly says: string;
  readonly well: boolean;
}

/** All the clusters in one line: how many, or the one thing that is wrong. */
export function clustersNow(clusters: readonly ClusterInfo[], unread = false): ClustersNow | null {
  if (unread) return { says: 'Flui cannot read the clusters right now', well: false };
  if (!clusters.length) return null;
  const wrong = clusters.filter((c) =>
    CALLS_FOR_A_LOOK.has(CLUSTER_STATUS[c.status]?.tone ?? 'muted'),
  );
  if (wrong.length === 1) {
    const [{ name, status }] = wrong;
    return { says: `${name}: ${CLUSTER_STATUS[status].label.toLowerCase()}`, well: false };
  }
  if (wrong.length) return { says: `${wrong.length} clusters need a look`, well: false };
  return { says: clusters.length === 1 ? '1 cluster' : `${clusters.length} clusters`, well: true };
}
