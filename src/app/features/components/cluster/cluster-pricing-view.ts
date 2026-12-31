export interface BillingPeriod {
  start: string;
  end: string;
  totalHours: number;
  elapsedHours: number;
}

export interface Breakdown {
  computeGross: string;
  computeNet: string;
  storageGross: string;
  storageNet: string;
  trafficGross: string;
  trafficNet: string;
}

export interface NodeSegment {
  serverType: string;
  startedAt: string;
  endedAt: string | null;
  hours: number;
  costGross: string;
  costNet: string;
}

export interface NodeMtd {
  nodeId: string;
  serverName: string;
  nodeType: string;
  currentServerType: string;
  providerResourceId: string | null;
  status: 'active' | 'terminated';
  billableHours: number;
  costGross: string;
  costNet: string;
  segments: NodeSegment[];
}

export interface VolumeMtd {
  volumeProviderId: string;
  kind: string;
  currentSizeGb: number;
  status: 'active' | 'terminated';
  costGross: string;
  costNet: string;
}

export interface TrafficInfo {
  outgoingBytes: number;
  ingoingBytes: number;
  includedBytes: number;
  overageBytes: number;
  overageCostGross: string;
  overageCostNet: string;
}

export interface ClusterBilling {
  /** False where Flui has no price list, and counts nothing. */
  priced?: boolean;
  clusterId: string;
  clusterName: string;
  provider: string;
  region: string;
  currency: string;
  billingPeriod: BillingPeriod;
  monthToDate: {
    totalGross: string;
    totalNet: string;
    breakdown: Breakdown;
    nodes: NodeMtd[];
    volumes: VolumeMtd[];
    traffic: TrafficInfo;
  };
  runRate: {
    monthlyGross: string;
    monthlyNet: string;
    breakdown: Breakdown;
    activeNodes: number;
    activeVolumes: number;
  };
  /** Absent from an API older than the forecast. */
  forecast?: {
    totalGross: string;
    totalNet: string;
    breakdown: Breakdown;
    remainingHours: number;
  };
  vat?: { included: boolean; ratePercent: string | null };
  billedAs?: string | null;
  pricingUrl?: string | null;
  unpricedItems?: number;
  listPricedItems?: number;
  calculatedAt: string;
}

/** The last row of the table: the same amounts, as the provider will charge them. */
export function withVatLabel(billing: ClusterBilling): string {
  const rate = billing.vat?.ratePercent;
  return rate ? `Total with ${rate}% VAT` : 'Total with VAT';
}

export interface NodeGroups {
  active: NodeMtd[];
  removed: NodeMtd[];
  removedGross: number;
  removedNet: number;
}

/** Machines removed this month are one line, not one row each: a fleet that scaled up and down fifteen times is still one master. */
export function groupNodes(nodes: NodeMtd[]): NodeGroups {
  const active = nodes.filter((n) => n.status === 'active');
  const removed = nodes.filter((n) => n.status !== 'active');
  return {
    active,
    removed,
    removedGross: removed.reduce((sum, n) => sum + Number.parseFloat(n.costGross || '0'), 0),
    removedNet: removed.reduce((sum, n) => sum + Number.parseFloat(n.costNet || '0'), 0),
  };
}

export function billingDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
