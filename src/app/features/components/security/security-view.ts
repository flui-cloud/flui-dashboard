import type { StatusTone } from '../../../ui/primitives/status';
import type {
  ExposureItem,
  NodeHygiene,
  SecurityOverview,
  SecurityState,
} from '../../model/security-overview.models';

export const STATE_LABEL: Record<SecurityState, string> = {
  ok: 'OK',
  attention: 'Attention',
  act: 'Action needed',
  'not-set-up': 'Not set up',
};

export const STATE_TONE: Record<SecurityState, StatusTone> = {
  ok: 'success',
  attention: 'warning',
  act: 'error',
  'not-set-up': 'neutral',
};

export function fixLabel(item: ExposureItem): string {
  switch (item.fix) {
    case 'platform-update':
      return `Flui ${item.fixVersion}`;
    case 'flui':
      return 'Flui is preparing a fixed build';
    case 'upstream':
      return 'Waiting for a fixed build upstream';
    default:
      return 'No fix published yet';
  }
}

export function findingsLabel(item: ExposureItem): string {
  return [
    item.exploited ? `${item.exploited} exploited` : '',
    item.critical ? `${item.critical} critical` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function findingsTone(item: ExposureItem): StatusTone {
  return item.exploited > 0 ? 'error' : 'warning';
}

export function whereLabel(item: ExposureItem, clusters: number): string {
  return clusters > 1 && item.clusters.length === clusters
    ? 'All clusters'
    : item.clusters.join(', ');
}

export interface ExposureRows {
  /** What a person should see first: open, or exploited whoever it waits on. */
  shown: ExposureItem[];
  /** Critical findings that wait upstream or for a published fix, behind a button. */
  waiting: ExposureItem[];
}

export function exposureRows(o: SecurityOverview): ExposureRows {
  const shown: ExposureItem[] = [];
  const waiting: ExposureItem[] = [];
  for (const item of o.exposure?.items ?? []) {
    (item.open || item.exploited > 0 ? shown : waiting).push(item);
  }
  return { shown, waiting };
}

export interface RebootCell {
  tone: StatusTone | null;
  label: string;
  /** The moment the label refers to, drawn after it. */
  at: string | null;
}

export interface NodeRow {
  node: NodeHygiene;
  updates: { tone: StatusTone; label: string };
  reboot: RebootCell;
  k3sTone: StatusTone | null;
}

/** A reboot its window will take is routine; the API says when it is not. */
export function rebootCell(node: NodeHygiene): RebootCell {
  if (node.rebootRequired === null) return { tone: null, label: '—', at: null };
  if (!node.rebootRequired) return { tone: null, label: 'Not needed', at: null };
  if (!node.rebootOverdue) return { tone: null, label: 'In the window of', at: node.rebootAt };
  if (!node.rebootAt) return { tone: 'warning', label: 'Pending, no window', at: null };
  return { tone: 'warning', label: 'Pending since', at: node.rebootPendingSince };
}

export function nodeRow(node: NodeHygiene): NodeRow {
  const updates =
    node.securityUpdates === null
      ? { tone: 'neutral' as const, label: 'Not reported' }
      : node.securityUpdates
        ? { tone: 'success' as const, label: 'On' }
        : { tone: 'warning' as const, label: 'Off' };
  return {
    node,
    updates,
    reboot: rebootCell(node),
    k3sTone: node.k3sBehind ? 'warning' : null,
  };
}

/** The API's own words when it gave any, so a refusal reads the same here as on the Agents page. */
export function errorMessage(err: unknown, fallback: string): string {
  const message = (err as { error?: { message?: unknown } } | null)?.error?.message;
  if (typeof message === 'string' && message.trim()) return message;
  if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  return fallback;
}

export function nodesToReboot(o: SecurityOverview): number {
  return (o.nodeHygiene?.items ?? []).filter((n) => n.rebootRequired).length;
}
