import { ServerArchitecture } from '../../shared/components/architecture-badge.component';

export type ProvisionMode = 'automatic' | 'manual';

export type PlacementStrategy = 'cheapest' | 'closest' | 'roomiest' | 'uniform' | 'spread';

export interface StrategyCopy {
  id: PlacementStrategy;
  label: string;
  optimises: string;
  when: string;
}

export const STRATEGIES: readonly StrategyCopy[] = [
  {
    id: 'cheapest',
    label: 'Cheapest',
    optimises: 'money',
    when: 'Workloads that tolerate latency — batch, staging, anything not user-facing.',
  },
  {
    id: 'closest',
    label: 'Closest',
    optimises: 'latency',
    when: "Production, where the network between nodes is what's slow.",
  },
  {
    id: 'roomiest',
    label: 'Roomiest',
    optimises: 'quiet',
    when: 'Load that arrives in steps — the next pod should not trigger another node.',
  },
  {
    id: 'uniform',
    label: 'Uniform',
    optimises: 'predictability',
    when: 'A fleet where every node is the same. This is what happens today, unchosen.',
  },
  {
    id: 'spread',
    label: 'Spread',
    optimises: 'resilience',
    when: 'One node per region before a second anywhere. With three regions and min 3, each region gets one.',
  },
];

export interface ScalingBounds {
  min: number;
  desired: number;
  max: number;
}

export interface ScalingLimits {
  hourlyBillingOnly: boolean;
  maxMonthlyCost: number | null;
}

export type CostScenarioKind = 'at-min' | 'short-peak' | 'daily-peak' | 'worst-case';

export interface CostScenario {
  kind: CostScenarioKind;
  label: string;
  /** With the cheapest machine on the list; null where it cannot be priced. */
  lowEur: number | null;
  /** With the dearest machine on the list. */
  highEur: number | null;
}

/**
 * What the node limits cost, as the API priced them from the provider's list.
 * The page shows it and never multiplies a price of its own.
 */
export interface ScalingCost {
  currency?: string;
  priced: boolean;
  says: string;
  unpricedShapes: string[];
  scenarios: CostScenario[];
  ceiling: {
    monthlyEur: number | null;
    nodesWithin: number | null;
    stopsBeforeMax: boolean;
    says: string;
  };
  suggestedCeilingEur: number | null;
}

export interface ScalingCostDraft {
  bounds: { min: number; max: number };
  shapes: string[];
  regions: string[];
  maxMonthlyCost: number | null;
}

export interface ScalingGroup {
  currency?: string;
  id: string;
  name: string;
  clusterId: string;
  clusterName: string;
  provider: string;
  bounds: ScalingBounds;
  regions: string[];
  shapes: string[];
  strategy: PlacementStrategy;
  settleSeconds: number;
  /** Percent of memory in use at which a node is added with nothing waiting. */
  memoryTriggerPercent?: number | null;
  limits: ScalingLimits;
  provision: ProvisionMode;
  standingOrders: StandingOrder[];
}

export type StandingOrderKind = 'expand' | 'replace';

export interface StandingOrder {
  kind: StandingOrderKind;
  shape: string;
  region: string;
  wanted: number;
  replaces: string | null;
  outlook: AvailabilityOutlook | null;
  drainable: DrainCheck | null;
}

export interface DrainCheck {
  ok: boolean;
  blockers: DrainBlocker[];
  cleared: string[];
}

export interface ReplacePlan {
  steps: { at: number; does: string; note?: string }[];
}

export interface DrainBlocker {
  kind:
    | 'dedicated-app'
    | 'bound-volume'
    | 'no-controller'
    | 'disruption-budget'
    | 'not-evictable'
    | 'is-master';
  what: string;
  fix: string;
}

export interface AvailabilityOutlook {
  state: 'available' | 'limited' | 'sold-out' | 'recovered';
  upIn: string[];
  downIn: string[];
  sinceHours: number | null;
  ageSeconds: number | null;
}

export interface FleetNode {
  id: string;
  name: string;
  shape: string;
  region: string;
  role: 'master' | 'worker';
  hourlyEur: number | null;
  architecture: ServerArchitecture | null;
  since: string;
  standIn: boolean;
  neverReplace: string | null;
}

export interface ScalingDecision {
  id: string;
  at: string;
  force: 'urgency' | 'opportunity' | 'person' | 'fleet';
  outcome:
    | 'added'
    | 'replaced'
    | 'removed'
    | 'declined'
    | 'alerted'
    | 'changed'
    | 'node-ordered'
    | 'node-joined'
    | 'purchase-failed'
    | 'node-drained'
    | 'node-removed';
  /** How many identical decisions in a row this one stands for. */
  repeats?: number;
  /** When the first of them was taken, when it stands for more than one. */
  since?: string;
  saw: string;
  did: string;
  why: string;
  shape?: string;
  region?: string;
  hourlyEur?: number | null;
  /** The purchase or removal this decision started, as it stands now. */
  operation: DecisionOperation | null;
}

export interface DecisionOperation {
  id: string;
  state: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  step: string | null;
  error: string | null;
  finishedAt: string | null;
}

export interface LadderRung {
  step: number;
  describes: string;
  shape: string | null;
  region: string | null;
  hourlyEur: number | null;
  outcome:
    'would-buy' | 'unavailable' | 'does-not-fit' | 'over-budget' | 'refused-by-limit' | 'alert';
  note?: string;
}

export interface AlarmExit {
  kind: 'raise-cap' | 'raise-max-nodes' | 'add-shape' | 'attach';
  label: string;
  toEur: number | null;
  toNodes: number | null;
  shape: string | null;
}

export interface AlarmBlock {
  headline: string;
  exits: AlarmExit[];
}

export interface ScalingPreview {
  currency?: string;
  pending: { app: string; cpu: string; memory: string } | null;
  opportunityHeldBecause: string | null;
  ladder: LadderRung[];
  chosen: LadderRung | null;
  asks?: string | null;
  /** The main block and the ways out, computed by the API; null when something would be bought. */
  blocked?: AlarmBlock | null;
  /** Room each node has left for new apps; null when the cluster could not be asked. */
  room?: FleetRoom | null;
  /** The node the group would give back now; `onItsOwn` false means a person approves it. */
  giveBack?: GiveBack | null;
}

export interface GiveBack {
  nodeId: string;
  node: string;
  onItsOwn: boolean;
}

export interface RoomAmount {
  cpuMillicores: number;
  memoryMi: number;
}

export interface NodeRoom {
  name: string;
  role: 'master' | 'worker';
  takesWork: boolean;
  allocatable: RoomAmount;
  requested: RoomAmount;
  /** What the same apps may grow to, each at its limit. Absent from an older API. */
  limits?: RoomAmount;
  /** What they use right now; null when it could not be read. */
  used?: RoomAmount | null;
  /** The applications with a replica here. Absent from an older API. */
  apps?: string[];
  free: RoomAmount;
}

export interface FleetRoom {
  nodes: NodeRoom[];
  largestFit: (RoomAmount & { node: string }) | null;
}

/**
 * What the dashboard sends when it writes a group. The same shape creates and
 * changes one: raising a ceiling is the same act as setting one, and the API
 * asks the same question of both.
 *
 * The node requirement stays out: the dashboard sets bounds and consent, and
 * leaves shape-level detail to the places that already edit it.
 */
export interface WriteScalingGroup {
  name: string;
  bounds: ScalingBounds;
  regions?: string[];
  shapes?: string[];
  strategy?: PlacementStrategy;
  settleSeconds?: number;
  memoryTriggerPercent?: number | null;
  limits?: { hourlyBillingOnly?: boolean; maxMonthlyCost?: number | null };
  provision?: ProvisionMode;
  /** Replaced whole when present; left out, the stored orders are kept. */
  standingOrders?: WriteStandingOrder[];
}

export interface WriteStandingOrder {
  kind: StandingOrderKind;
  shape: string;
  region: string;
  wanted: number;
  replaces: string | null;
}
