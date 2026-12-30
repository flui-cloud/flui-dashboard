import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';
import { ServerArchitecture } from '../../shared/components/architecture-badge.component';
import {
  AvailabilityOutlook,
  DrainCheck,
  FleetNode,
  LadderRung,
  PlacementStrategy,
  ProvisionMode,
  ScalingBounds,
  ScalingCost,
  ScalingCostDraft,
  DecisionOperation,
  FleetRoom,
  GiveBack,
  ScalingDecision,
  ScalingLimits,
  ScalingPreview,
  StandingOrder,
  StandingOrderKind,
  WriteScalingGroup,
  AlarmBlock,
} from '../model/scaling-group.models';
import {
  CatalogueReadingState,
  ClusterScalingRow,
  FleetHistory,
  FleetHistoryPoint,
  FleetLoad,
  FleetReading,
  NodeRequirement,
  OpenAlarm,
  ProviderScalingCapability,
  RemovalPreview,
  ScalingModeLabel,
  SectionGroup,
  ShapeCatalogue,
} from '../model/scaling-section.models';

interface WireCapability {
  provider: string;
  canProvision: boolean;
  hasCatalogue: boolean;
  billing: 'hourly' | 'monthly' | 'none';
}

interface WireBounds {
  min: number;
  desired: number;
  max: number;
}

interface WireLimits {
  hourlyBillingOnly: boolean;
  maxMonthlyCost: number | null;
}

interface WireOutlook {
  state: AvailabilityOutlook['state'];
  upIn: string[];
  downIn: string[];
  sinceHours: number | null;
  ageSeconds: number | null;
}

interface WireDrainCheck {
  ok: boolean;
  blockers: { kind: string; what: string; fix: string }[];
  cleared: string[];
}

interface WireStandingOrder {
  kind: StandingOrderKind;
  shape: string;
  region: string;
  wanted: number;
  replaces: string | null;
  outlook: WireOutlook | null;
  drainable: WireDrainCheck | null;
}

interface WireGroup {
  currency?: string;
  id: string;
  name: string;
  clusterId: string;
  clusterName: string;
  provider: string;
  capability: WireCapability;
  buyableRegions: string[] | null;
  bounds: WireBounds;
  regions: string[];
  shapes: string[];
  strategy: PlacementStrategy;
  settleSeconds: number;
  memoryTriggerPercent?: number | null;
  limits: WireLimits;
  provision: ProvisionMode;
  standingOrders: WireStandingOrder[];
  requirement: NodeRequirement | null;
  acts: WireActuation;
  purchaseHeld?: {
    failedAt: string;
    error: string | null;
    until?: string | null;
    cause?: 'sold-out' | 'did-not-join' | null;
  } | null;
  purchase?: WirePurchase | null;
  cost?: ScalingCost | null;
}

interface WirePurchase {
  decisionId: string;
  decidedAt: string;
  shape: string | null;
  region: string | null;
  state: 'buying' | 'joined' | 'failed';
  says: string;
  operation: { id: string; progress: number; finishedAt: string | null };
}

interface WireActuation {
  acts: boolean;
  says: string;
  mode?: ScalingModeLabel['mode'];
  label?: string;
  attention?: boolean;
}

interface WireRow {
  currency?: string;
  clusterId: string;
  clusterName: string;
  capability: WireCapability;
  groupId: string | null;
  groupCount: number;
  bounds: WireBounds | null;
  nodes: number;
  monthlyEur: number | null;
  unpricedNodes: number;
  monthlyCap: number | null;
  pendingPods: number | null;
  acts: boolean;
  mode?: ScalingModeLabel | null;
  openOrders: number;
  blockedOrders: number;
  openAlarm: OpenAlarm | null;
  lastDecisionAt: string | null;
  needsPerson: string | null;
}

interface WireRung {
  step: number;
  describes: string;
  shape: string | null;
  region: string | null;
  hourlyEur: number | null;
  outcome: LadderRung['outcome'];
  note?: string;
}

interface WirePreview {
  currency?: string;
  groupId: string;
  pending: { app: string; cpu: string; memory: string } | null;
  opportunityHeldBecause: string | null;
  ladder: WireRung[];
  chosen: WireRung | null;
  asks: string | null;
  blocked?: AlarmBlock | null;
  room?: FleetRoom | null;
  giveBack?: GiveBack | null;
}

interface WireDecision {
  id: string;
  at: string;
  repeats?: number;
  since?: string;
  force: ScalingDecision['force'];
  outcome: ScalingDecision['outcome'];
  saw: string;
  did: string;
  why: string;
  asks: string | null;
  shape: string | null;
  region: string | null;
  hourlyEur: number | null;
  operation?: DecisionOperation | null;
}

interface WireOrderedShape {
  shape: string;
  allowed: boolean;
  architecture?: ServerArchitecture | null;
  outlook: WireOutlook | null;
  why: string;
  facts?: {
    cores: number;
    memoryMi: number;
    hourlyEur: number | null;
    monthlyEur: number | null;
  } | null;
}

interface WireCatalogue {
  currency?: string;
  groupId: string;
  provider: string;
  reading: CatalogueReadingState;
  ageSeconds: number | null;
  stale: boolean;
  says: string;
  shapes: WireOrderedShape[];
}

interface WireHistoryPoint {
  at: string;
  byShape: Record<string, number>;
  nodes: number;
  hourlyEur: number;
  unpricedNodes: number;
  load?: FleetLoad | null;
}

interface WireNode {
  id: string;
  serverName: string;
  nodeType: 'master' | 'worker';
  ipAddress: string | null;
  status: string;
  providerResourceId: string;
  provider: string;
  region: string | null;
  serverType: string | null;
  hourlyPriceEur: number | null;
  architecture?: ServerArchitecture | null;
  createdAt: string;
  metadata: Record<string, unknown>;
}

interface WireHistory {
  currency?: string;
  clusterId: string;
  from: string;
  to: string;
  stepSeconds: number;
  points: WireHistoryPoint[];
  orphanedIntervals: number;
  orphanedOpenIntervals: number;
  message: string | null;
}

export type HistoryWindow = '1h' | '24h' | '7d' | '30d';

/** A stretch picked on the History chart. */
export interface HistoryZoom {
  from: Date;
  to: Date;
}

/** Each window read at a step that keeps a short-lived node visible in it. */
export const HISTORY_WINDOWS: Record<HistoryWindow, Record<string, number>> = {
  '1h': { hours: 1, stepMinutes: 2 },
  '24h': { hours: 24, stepMinutes: 15 },
  '7d': { days: 7, stepHours: 2 },
  '30d': { days: 30, stepHours: 24 },
};

@Injectable({ providedIn: 'root' })
export class ScalingApiService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  private get base(): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/infrastructure`;
  }

  rows(): Observable<ClusterScalingRow[]> {
    return this.http.get<WireRow[]>(`${this.base}/scaling`).pipe(map((rows) => rows.map(toRow)));
  }

  row(clusterId: string): Observable<ClusterScalingRow> {
    return this.http.get<WireRow>(`${this.base}/clusters/${clusterId}/scaling`).pipe(map(toRow));
  }

  group(groupId: string): Observable<SectionGroup> {
    return this.http.get<WireGroup>(`${this.base}/scaling-groups/${groupId}`).pipe(map(toGroup));
  }

  preview(groupId: string): Observable<ScalingPreview> {
    return this.http
      .get<WirePreview>(`${this.base}/scaling-groups/${groupId}/preview`)
      .pipe(map(toPreview));
  }

  decisions(
    groupId: string,
    limit = 50,
    filter: { outcome?: string; before?: string; since?: string; until?: string } = {},
  ): Observable<ScalingDecision[]> {
    const params: Record<string, string | number> = { limit, collapse: 'true' };
    if (filter.outcome) params['outcome'] = filter.outcome;
    if (filter.before) params['before'] = filter.before;
    if (filter.since) params['since'] = filter.since;
    if (filter.until) params['until'] = filter.until;
    return this.http
      .get<WireDecision[]>(`${this.base}/scaling-groups/${groupId}/decisions`, {
        params,
      })
      .pipe(map((rows) => rows.map(toDecision)));
  }

  clusterDecisions(clusterId: string, limit = 50): Observable<ScalingDecision[]> {
    return this.http
      .get<WireDecision[]>(`${this.base}/clusters/${clusterId}/scaling-decisions`, {
        params: { limit },
      })
      .pipe(map((rows) => rows.map(toDecision)));
  }

  outlook(groupId: string): Observable<ShapeCatalogue> {
    return this.http
      .get<WireCatalogue>(`${this.base}/scaling-groups/${groupId}/catalogue`)
      .pipe(map(toCatalogue));
  }

  history(
    clusterId: string,
    window: HistoryWindow = '30d',
    zoom: HistoryZoom | null = null,
  ): Observable<FleetHistory> {
    const params: Record<string, string | number> = zoom
      ? { from: zoom.from.toISOString(), to: zoom.to.toISOString() }
      : HISTORY_WINDOWS[window];
    return this.http
      .get<WireHistory>(
        `${this.appConfig.apiBaseUrl}/api/v1/infrastructure/clusters/${clusterId}/fleet/history`,
        { params },
      )
      .pipe(map(toHistory));
  }

  /**
   * The figure a person agrees to: how large this cluster may become and how
   * much it may spend with nobody in the room. One shape writes and rewrites
   * it, because raising a ceiling is the same act as setting one.
   */
  createGroup(clusterId: string, body: WriteScalingGroup): Observable<SectionGroup> {
    return this.http
      .post<WireGroup>(`${this.base}/clusters/${clusterId}/scaling-groups`, body)
      .pipe(map(toGroup));
  }

  updateGroup(groupId: string, body: WriteScalingGroup): Observable<SectionGroup> {
    return this.http
      .patch<WireGroup>(`${this.base}/scaling-groups/${groupId}`, body)
      .pipe(map(toGroup));
  }

  /** Buys, once, the machine a manual group proposes; the group stays manual. */
  approvePurchase(
    groupId: string,
    machine: { shape: string; region: string },
  ): Observable<{ did: string }> {
    return this.http.post<{ did: string }>(
      `${this.base}/scaling-groups/${groupId}/approve-purchase`,
      machine,
    );
  }

  /** Gives back, once, the node a manual group names; the group stays manual. */
  approveRemoval(groupId: string, node: string): Observable<{ did: string }> {
    return this.http.post<{ did: string }>(
      `${this.base}/scaling-groups/${groupId}/approve-removal`,
      { node },
    );
  }

  /** How a cluster gains or loses a node: the floor and the target move together. */
  setFloor(groupId: string, min: number): Observable<SectionGroup> {
    return this.http
      .patch<WireGroup>(`${this.base}/scaling-groups/${groupId}/floor`, { min })
      .pipe(map(toGroup));
  }

  /**
   * Which machine a lower floor or target would give back, what runs on it and
   * where it would start again, asked before anything is saved.
   */
  removalPreview(
    groupId: string,
    proposed: { min?: number; desired?: number },
  ): Observable<RemovalPreview> {
    return this.http.post<RemovalPreview>(
      `${this.base}/scaling-groups/${groupId}/removal-preview`,
      proposed,
    );
  }

  /** Lets a group held back by a failed purchase buy again; buys nothing itself. */
  retryPurchase(groupId: string): Observable<SectionGroup> {
    return this.http
      .post<WireGroup>(`${this.base}/scaling-groups/${groupId}/retry-purchase`, {})
      .pipe(map(toGroup));
  }

  /** What node limits would cost before they are saved, priced by the API. */
  cost(clusterId: string, draft: Partial<ScalingCostDraft>): Observable<ScalingCost> {
    return this.http.post<ScalingCost>(`${this.base}/clusters/${clusterId}/scaling/cost`, draft);
  }

  deleteGroup(groupId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/scaling-groups/${groupId}`);
  }

  fleet(clusterId: string): Observable<FleetReading> {
    return this.http
      .get<WireNode[]>(`${this.base}/clusters/${clusterId}/nodes`)
      .pipe(map((nodes) => ({ nodes: nodes.map(toFleetNode), unavailable: null })));
  }
}

function toCapability(wire: WireCapability): ProviderScalingCapability {
  return {
    provider: wire.provider,
    canProvision: wire.canProvision,
    hasCatalogue: wire.hasCatalogue,
    billing: wire.billing,
  };
}

function toBounds(wire: WireBounds): ScalingBounds {
  return { min: wire.min, desired: wire.desired, max: wire.max };
}

function toLimits(wire: WireLimits): ScalingLimits {
  return {
    hourlyBillingOnly: wire.hourlyBillingOnly,
    maxMonthlyCost: wire.maxMonthlyCost,
  };
}

function toOutlook(wire: WireOutlook): AvailabilityOutlook {
  return {
    state: wire.state,
    upIn: wire.upIn,
    downIn: wire.downIn,
    sinceHours: wire.sinceHours,
    ageSeconds: wire.ageSeconds,
  };
}

function toDrainCheck(wire: WireDrainCheck): DrainCheck {
  return {
    ok: wire.ok,
    blockers: wire.blockers.map((blocker) => ({
      kind: blocker.kind as DrainCheck['blockers'][number]['kind'],
      what: blocker.what,
      fix: blocker.fix,
    })),
    cleared: wire.cleared,
  };
}

function toStandingOrder(wire: WireStandingOrder): StandingOrder {
  return {
    kind: wire.kind,
    shape: wire.shape,
    region: wire.region,
    wanted: wire.wanted,
    replaces: wire.replaces,
    outlook: wire.outlook ? toOutlook(wire.outlook) : null,
    drainable: wire.drainable ? toDrainCheck(wire.drainable) : null,
  };
}

function toGroup(wire: WireGroup): SectionGroup {
  return {
    id: wire.id,
    name: wire.name,
    clusterId: wire.clusterId,
    clusterName: wire.clusterName,
    provider: wire.provider,
    capability: toCapability(wire.capability),
    buyableRegions: wire.buyableRegions ?? null,
    bounds: toBounds(wire.bounds),
    regions: wire.regions,
    shapes: wire.shapes,
    strategy: wire.strategy,
    settleSeconds: wire.settleSeconds,
    memoryTriggerPercent: wire.memoryTriggerPercent ?? null,
    limits: toLimits(wire.limits),
    provision: wire.provision,
    standingOrders: wire.standingOrders.map(toStandingOrder),
    requirement: wire.requirement,
    acts: wire.acts,
    currency: wire.currency,
    cost: wire.cost ?? null,
    purchaseHeld: wire.purchaseHeld
      ? {
          failedAt: new Date(wire.purchaseHeld.failedAt),
          error: wire.purchaseHeld.error,
          until: wire.purchaseHeld.until ? new Date(wire.purchaseHeld.until) : null,
          cause: wire.purchaseHeld.cause ?? null,
        }
      : null,
    purchase: wire.purchase
      ? {
          decisionId: wire.purchase.decisionId,
          decidedAt: new Date(wire.purchase.decidedAt),
          shape: wire.purchase.shape,
          region: wire.purchase.region,
          state: wire.purchase.state,
          says: wire.purchase.says,
          operationId: wire.purchase.operation.id,
          progress: wire.purchase.operation.progress,
          finishedAt: wire.purchase.operation.finishedAt
            ? new Date(wire.purchase.operation.finishedAt)
            : null,
        }
      : null,
  };
}

function toRow(wire: WireRow): ClusterScalingRow {
  return {
    clusterId: wire.clusterId,
    clusterName: wire.clusterName,
    capability: toCapability(wire.capability),
    groupId: wire.groupId,
    groupCount: wire.groupCount,
    bounds: wire.bounds ? toBounds(wire.bounds) : null,
    nodes: wire.nodes,
    monthlyEur: wire.monthlyEur,
    currency: wire.currency,
    unpricedNodes: wire.unpricedNodes,
    monthlyCap: wire.monthlyCap,
    pendingPods: wire.pendingPods,
    acts: wire.acts,
    mode: wire.mode ?? null,
    openOrders: wire.openOrders,
    blockedOrders: wire.blockedOrders,
    openAlarm: wire.openAlarm,
    lastDecisionAt: wire.lastDecisionAt,
    needsPerson: wire.needsPerson,
  };
}

function toRung(wire: WireRung): LadderRung {
  return {
    step: wire.step,
    describes: wire.describes,
    shape: wire.shape,
    region: wire.region,
    hourlyEur: wire.hourlyEur,
    outcome: wire.outcome,
    note: wire.note,
  };
}

function toPreview(wire: WirePreview): ScalingPreview {
  return {
    pending: wire.pending,
    opportunityHeldBecause: wire.opportunityHeldBecause,
    ladder: wire.ladder.map(toRung),
    chosen: wire.chosen ? toRung(wire.chosen) : null,
    asks: wire.asks,
    blocked: wire.blocked ?? null,
    room: wire.room ?? null,
    giveBack: wire.giveBack ?? null,
    currency: wire.currency,
  };
}

function toDecision(wire: WireDecision): ScalingDecision {
  return {
    id: wire.id,
    at: wire.at,
    force: wire.force,
    outcome: wire.outcome,
    saw: wire.saw,
    did: wire.did,
    why: wire.why,
    shape: wire.shape ?? undefined,
    region: wire.region ?? undefined,
    hourlyEur: wire.hourlyEur,
    operation: wire.operation ?? null,
    repeats: wire.repeats,
    since: wire.since,
  };
}

function toCatalogue(wire: WireCatalogue): ShapeCatalogue {
  return {
    provider: wire.provider,
    currency: wire.currency,
    reading: wire.reading,
    ageSeconds: wire.ageSeconds,
    stale: wire.stale,
    says: wire.says,
    shapes: wire.shapes.map((shape) => ({
      shape: shape.shape,
      allowed: shape.allowed,
      architecture: shape.architecture ?? null,
      outlook: shape.outlook ? toOutlook(shape.outlook) : null,
      why: shape.why,
      facts: shape.facts ?? null,
    })),
  };
}

function toHistoryPoint(wire: WireHistoryPoint): FleetHistoryPoint {
  return {
    at: new Date(wire.at),
    load: wire.load ?? null,
    byShape: wire.byShape,
    nodes: wire.nodes,
    hourlyEur: wire.hourlyEur,
    unpricedNodes: wire.unpricedNodes,
  };
}

function toHistory(wire: WireHistory): FleetHistory {
  return {
    from: new Date(wire.from),
    to: new Date(wire.to),
    stepSeconds: wire.stepSeconds,
    currency: wire.currency,
    points: wire.points.map(toHistoryPoint),
    orphanedIntervals: wire.orphanedIntervals,
    orphanedOpenIntervals: wire.orphanedOpenIntervals,
    message: wire.message,
  };
}

const UNKNOWN_SHAPE = 'unknown';

const MASTER_NEVER_REPLACED =
  'It is the master: it carries the control plane and storage nothing can move.';

function toFleetNode(wire: WireNode): FleetNode {
  return {
    id: wire.id,
    name: wire.serverName,
    shape: wire.serverType ?? UNKNOWN_SHAPE,
    region: wire.region ?? UNKNOWN_SHAPE,
    role: wire.nodeType,
    hourlyEur: wire.hourlyPriceEur ?? null,
    architecture: wire.architecture ?? null,
    since: wire.createdAt,
    standIn: false,
    neverReplace: wire.nodeType === 'master' ? MASTER_NEVER_REPLACED : null,
  };
}
