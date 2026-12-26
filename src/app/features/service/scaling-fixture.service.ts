import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import {
  AvailabilityOutlook,
  ScalingCost,
  ScalingDecision,
  ScalingPreview,
  WriteScalingGroup,
} from '../model/scaling-group.models';
import {
  ClusterScalingRow,
  FleetHistory,
  FleetReading,
  ProviderScalingCapability,
  SectionGroup,
  ShapeCatalogue,
  RemovalPreview,
} from '../model/scaling-section.models';
import { ScalingApiService } from './scaling-api.service';

const HETZNER: ProviderScalingCapability = {
  provider: 'hetzner',
  canProvision: true,
  hasCatalogue: true,
  billing: 'hourly',
};

const CONTABO: ProviderScalingCapability = {
  provider: 'contabo',
  canProvision: false,
  hasCatalogue: true,
  billing: 'monthly',
};

const BYOS: ProviderScalingCapability = {
  provider: 'byos',
  canProvision: false,
  hasCatalogue: false,
  billing: 'none',
};

const ago = (hours: number): string =>
  new Date(Date.UTC(2026, 7, 27, 20, 0, 0) - hours * 3_600_000).toISOString();

const ROWS: ClusterScalingRow[] = [
  {
    clusterId: 'c-prod',
    clusterName: 'prod-eu',
    capability: HETZNER,
    groupId: 'g-prod',
    groupCount: 1,
    bounds: { min: 2, desired: 3, max: 6 },
    nodes: 3,
    monthlyEur: 16.2,
    unpricedNodes: 0,
    monthlyCap: 60,
    pendingPods: 0,
    acts: true,
    openOrders: 1,
    blockedOrders: 1,
    openAlarm: null,
    lastDecisionAt: ago(0.1),
    needsPerson: null,
  },
  {
    clusterId: 'c-batch',
    clusterName: 'eu-batch',
    capability: HETZNER,
    groupId: 'g-batch',
    groupCount: 1,
    bounds: { min: 1, desired: 2, max: 4 },
    nodes: 1,
    monthlyEur: 5.4,
    unpricedNodes: 0,
    monthlyCap: 40,
    pendingPods: 2,
    acts: false,
    openOrders: 0,
    blockedOrders: 0,
    openAlarm: null,
    lastDecisionAt: ago(0.05),
    needsPerson:
      'Two pods cannot be placed and this group only decides — it named the shape it would have added and stopped.',
  },
  {
    clusterId: 'c-onprem',
    clusterName: 'on-prem-1',
    capability: BYOS,
    groupId: 'g-onprem',
    groupCount: 1,
    bounds: { min: 3, desired: 3, max: 3 },
    nodes: 2,
    monthlyEur: null,
    unpricedNodes: 2,
    monthlyCap: null,
    pendingPods: 1,
    acts: false,
    openOrders: 0,
    blockedOrders: 0,
    openAlarm: {
      since: ago(74),
      asks: 'Attach a machine holding at least 4 CPU and 8Gi, then join it with `flui node connect`. Flui cannot create a server on byos.',
    },
    lastDecisionAt: ago(0.2),
    needsPerson:
      'Below its floor — 2 nodes where 3 are required. An alarm raised on ' +
      ago(74).slice(0, 10) +
      ' is still open: it stands until this group decides something else.',
  },
  {
    clusterId: 'c-edge',
    clusterName: 'edge-de',
    capability: CONTABO,
    groupId: 'g-edge',
    groupCount: 1,
    bounds: { min: 1, desired: 2, max: 3 },
    nodes: 2,
    monthlyEur: 12.98,
    unpricedNodes: 1,
    monthlyCap: 30,
    pendingPods: null,
    acts: false,
    openOrders: 1,
    blockedOrders: 0,
    openAlarm: null,
    lastDecisionAt: ago(1.4),
    needsPerson: null,
  },
  {
    clusterId: 'c-staging',
    clusterName: 'staging-hz',
    capability: HETZNER,
    groupId: null,
    groupCount: 0,
    bounds: null,
    nodes: 2,
    monthlyEur: 10.8,
    unpricedNodes: 0,
    monthlyCap: null,
    pendingPods: 0,
    acts: false,
    openOrders: 0,
    blockedOrders: 0,
    openAlarm: null,
    lastDecisionAt: null,
    needsPerson:
      'No scaling group. This cluster will not grow, and nothing will raise an alarm when it should have.',
  },
  {
    clusterId: 'c-spare',
    clusterName: 'lab-hz',
    capability: HETZNER,
    groupId: 'g-spare',
    groupCount: 1,
    bounds: { min: 1, desired: 1, max: 3 },
    nodes: 2,
    monthlyEur: 13.98,
    unpricedNodes: 0,
    monthlyCap: 30,
    pendingPods: 0,
    acts: true,
    openOrders: 0,
    blockedOrders: 0,
    openAlarm: {
      since: ago(0.7),
      groupId: 'g-spare',
      asks: 'lab-hz-worker-1 is above the target of 1 node and cannot go back: 5 applications keep their data on it. Keep it, or clear what is in the way.',
      kind: 'give-back',
      giveBack: {
        node: 'lab-hz-worker-1',
        nodes: 2,
        target: 1,
        monthlyEur: 6.99,
        keepNodes: 2,
        says: '5 applications keep their data on it',
        reasons: [
          {
            kind: 'data-on-node',
            title: 'Keep their data on this machine',
            fix: 'Back the data up, then redeploy the app with storage any machine can reach, or delete it.',
            items: [
              { label: 'postgresql-04f3a9-j3fkkt', applicationId: 'a-pg1' },
              { label: 'postgresql-549cab-qu2xow', applicationId: 'a-pg2' },
              { label: 'postgresql-2b10a0-yofuh1', applicationId: 'a-pg3' },
              { label: 'postgresql-c653b7-qsx6du', applicationId: 'a-pg4' },
              { label: 'linkding-05acd3-ocd26l', applicationId: 'a-ld' },
            ],
          },
        ],
      },
    },
    lastDecisionAt: ago(0.02),
    needsPerson: null,
  },
];

const GROUPS: Record<string, SectionGroup> = {
  'g-prod': {
    id: 'g-prod',
    name: 'general',
    clusterId: 'c-prod',
    clusterName: 'prod-eu',
    provider: 'hetzner',
    capability: HETZNER,
    buyableRegions: ['fsn1', 'nbg1', 'hel1'],
    bounds: { min: 2, desired: 3, max: 6 },
    regions: ['fsn1', 'nbg1'],
    shapes: ['cx32', 'cx42'],
    strategy: 'closest',
    settleSeconds: 30,
    limits: { hourlyBillingOnly: false, maxMonthlyCost: 60 },
    provision: 'automatic',
    acts: {
      acts: true,
      says: 'This group adds nodes through the provider API on its own, up to €60 a month and 6 nodes.',
    },
    requirement: null,
    purchaseHeld: null,
    standingOrders: [
      {
        kind: 'replace',
        shape: 'cx42',
        region: 'fsn1',
        wanted: 1,
        replaces: 'prod-eu-worker-2',
        outlook: {
          state: 'available',
          upIn: ['fsn1', 'nbg1'],
          downIn: [],
          sinceHours: null,
          ageSeconds: 214,
        },
        drainable: {
          ok: false,
          blockers: [
            {
              kind: 'dedicated-app',
              what: 'postgres-main',
              fix: 'postgres-main keeps its data on this machine. Back it up, then delete or redeploy it elsewhere.',
            },
            {
              kind: 'disruption-budget',
              what: 'flui-apps/checkout-pdb (covers flui-apps/checkout-7d8f)',
              fix: 'The budget permits no further disruption. Scale the workload up, or relax the budget, before this node can be emptied.',
            },
          ],
          cleared: [
            '6 DaemonSet pod(s) stay where they are: a drain neither evicts them nor waits for them.',
            '9 pod(s) are managed by a controller that will place them again elsewhere.',
          ],
        },
      },
    ],
  },
  'g-batch': {
    id: 'g-batch',
    name: 'heavy-jobs',
    clusterId: 'c-batch',
    clusterName: 'eu-batch',
    provider: 'hetzner',
    capability: HETZNER,
    buyableRegions: ['fsn1', 'nbg1', 'hel1'],
    bounds: { min: 1, desired: 2, max: 4 },
    regions: ['fsn1'],
    shapes: ['cx42'],
    strategy: 'roomiest',
    settleSeconds: 30,
    limits: { hourlyBillingOnly: false, maxMonthlyCost: 40 },
    provision: 'manual',
    acts: {
      acts: false,
      says: 'This group decides and does not act. Set it to add nodes automatically for anything it decides to reach a provider.',
    },
    requirement: null,
    purchaseHeld: null,
    standingOrders: [],
  },
  'g-spare': {
    id: 'g-spare',
    name: 'general',
    clusterId: 'c-spare',
    clusterName: 'lab-hz',
    provider: 'hetzner',
    capability: HETZNER,
    buyableRegions: ['fsn1', 'nbg1', 'hel1'],
    bounds: { min: 1, desired: 1, max: 3 },
    regions: ['fsn1'],
    shapes: ['cx23'],
    strategy: 'cheapest',
    settleSeconds: 30,
    limits: { hourlyBillingOnly: false, maxMonthlyCost: 30 },
    provision: 'automatic',
    acts: {
      acts: true,
      says: 'This group adds nodes through the provider API on its own, up to €30 a month and 3 nodes.',
    },
    requirement: null,
    purchaseHeld: null,
    standingOrders: [],
  },
};

const PREVIEWS: Record<string, ScalingPreview> = {
  'g-prod': {
    pending: null,
    opportunityHeldBecause: null,
    ladder: [
      {
        step: 1,
        describes: 'The preferred shape, in the cluster’s own region',
        shape: 'cx42',
        region: 'fsn1',
        hourlyEur: 0.0148,
        outcome: 'would-buy',
      },
    ],
    chosen: {
      step: 1,
      describes: 'The preferred shape, in the cluster’s own region',
      shape: 'cx42',
      region: 'fsn1',
      hourlyEur: 0.0148,
      outcome: 'would-buy',
    },
    asks: null,
  },
  'g-batch': {
    pending: { app: 'flui-apps/render-9f2', cpu: '2000m', memory: '8192Mi' },
    opportunityHeldBecause:
      '2 pod(s) cannot be placed. Urgency always wins, and no standing order runs while one is waiting.',
    ladder: [
      {
        step: 1,
        describes: 'The preferred shape, in the cluster’s own region',
        shape: 'cx42',
        region: 'fsn1',
        hourlyEur: 0.0148,
        outcome: 'would-buy',
      },
    ],
    chosen: {
      step: 1,
      describes: 'The preferred shape, in the cluster’s own region',
      shape: 'cx42',
      region: 'fsn1',
      hourlyEur: 0.0148,
      outcome: 'would-buy',
    },
    asks: null,
  },
  'g-spare': {
    pending: null,
    opportunityHeldBecause: null,
    ladder: [],
    chosen: null,
    asks: null,
    blocked: {
      headline: 'Scaling needed — blocked by the spending ceiling',
      exits: [
        {
          kind: 'raise-cap',
          label: 'Raise the spending ceiling to €34',
          toEur: 34,
          toNodes: null,
          shape: null,
        },
        {
          kind: 'attach',
          label: 'Attach a machine yourself',
          toEur: null,
          toNodes: null,
          shape: null,
        },
      ],
    },
  },
};

const DECISIONS: Record<string, ScalingDecision[]> = {
  'g-prod': [
    {
      id: 'd-1',
      at: ago(0.1),
      force: 'opportunity',
      outcome: 'declined',
      saw: 'Nothing is waiting. The fleet is at 3 nodes against a target of 3.',
      did: 'Nothing.',
      why: 'prod-eu-worker-2 cannot be emptied, so nothing is added to replace it. postgres-main: back it up, then delete or redeploy it elsewhere. flui-apps/checkout-pdb: the budget permits no further disruption.',
      shape: 'cx42',
      region: 'fsn1',
      hourlyEur: 0.0148,
      operation: null,
    },
    {
      id: 'd-2',
      at: ago(9),
      force: 'urgency',
      outcome: 'added',
      saw: '1 pod(s) the scheduler could not place, waiting for 64s.',
      did: 'Ordered a cx32 in fsn1; it joins once provisioned.',
      why: 'Would add a cx32 in fsn1 at €0.0074/h, about €5.4 a month. This group adds nodes automatically, and the ladder chose within its ceilings.',
      shape: 'cx32',
      region: 'fsn1',
      hourlyEur: 0.0074,
      operation: null,
    },
    {
      id: 'd-3',
      at: ago(31),
      force: 'opportunity',
      outcome: 'removed',
      saw: 'Nothing is waiting. The fleet is at 4 nodes against a target of 3.',
      did: 'Removed prod-eu-worker-4, which can be emptied, bringing the fleet to 3 against a target of 3.',
      why: 'The fleet is above its target and the node can be emptied.',
      shape: 'cx32',
      region: 'fsn1',
      hourlyEur: 0.0074,
      operation: null,
    },
  ],
  'g-batch': [
    {
      id: 'd-4',
      at: ago(0.05),
      force: 'urgency',
      outcome: 'declined',
      saw: '2 pod(s) the scheduler could not place, waiting for 402s. The largest asks for 2000m and 8192Mi (flui-apps/render-9f2).',
      did: 'Would add a cx42 in fsn1 at €0.0148/h, about €10.8 a month.',
      why: 'Nothing may be added without being asked: no spending was granted to this installation. Set SCALING_CONCESSION_MONTHLY_EUR to the most it may commit to per month, and scaling groups set to add nodes automatically will act up to that figure.',
      shape: 'cx42',
      region: 'fsn1',
      hourlyEur: 0.0148,
      operation: null,
    },
  ],
};

const CATALOGUE: ShapeCatalogue = {
  provider: 'hetzner',
  reading: 'read',
  ageSeconds: 214,
  stale: false,
  says: 'Read 3 minutes ago. It orders the candidates and decides nothing.',
  shapes: [
    {
      shape: 'cx42',
      allowed: true,
      architecture: 'x86',
      outlook: {
        state: 'available',
        upIn: ['fsn1', 'nbg1'],
        downIn: [],
        sinceHours: null,
        ageSeconds: 214,
      },
      why: 'Up in both regions this group may add nodes in.',
    },
    {
      shape: 'cx32',
      allowed: true,
      architecture: 'x86',
      outlook: {
        state: 'limited',
        upIn: ['nbg1'],
        downIn: ['fsn1'],
        sinceHours: null,
        ageSeconds: 214,
      },
      why: 'Down in fsn1, which is where this cluster’s network is.',
    },
  ],
};

const OUTLOOK: Record<string, AvailabilityOutlook> = {
  cx42: {
    state: 'available',
    upIn: ['fsn1', 'nbg1'],
    downIn: [],
    sinceHours: null,
    ageSeconds: 214,
  },
  cx32: {
    state: 'limited',
    upIn: ['nbg1'],
    downIn: ['fsn1'],
    sinceHours: null,
    ageSeconds: 214,
  },
};

const FLEET: FleetReading = {
  nodes: [
    {
      id: 'n-1',
      name: 'prod-eu-master',
      shape: 'cx32',
      region: 'fsn1',
      role: 'master',
      hourlyEur: 0.0074,
      architecture: 'x86',
      since: ago(2200),
      standIn: false,
      neverReplace: 'The master carries the control plane and storage nothing can move.',
    },
    {
      id: 'n-2',
      name: 'prod-eu-worker-2',
      shape: 'cx32',
      region: 'fsn1',
      role: 'worker',
      hourlyEur: 0.0074,
      architecture: 'x86',
      since: ago(1400),
      standIn: false,
      neverReplace: null,
    },
    {
      id: 'n-3',
      name: 'prod-eu-worker-3',
      shape: 'cx32',
      region: 'fsn1',
      role: 'worker',
      hourlyEur: 0.0074,
      architecture: 'x86',
      since: ago(9),
      standIn: false,
      neverReplace: null,
    },
  ],
  unavailable: null,
};

function fleetOn(day: number): number {
  if (day < 20) return 2;
  if (day === 28) return 4;
  return 3;
}

const HISTORY: FleetHistory = {
  from: new Date(Date.UTC(2026, 6, 28)),
  to: new Date(Date.UTC(2026, 7, 27)),
  stepSeconds: 86_400,
  points: Array.from({ length: 30 }, (_, day) => {
    const nodes = fleetOn(day);
    return {
      at: new Date(Date.UTC(2026, 6, 28).valueOf() + day * 86_400_000),
      byShape: { cx32: nodes },
      nodes,
      hourlyEur: 0.0074 * nodes,
      unpricedNodes: 0,
    };
  }),
  orphanedIntervals: 2,
  orphanedOpenIntervals: 1,
  message:
    '2 billing interval(s) in this window belong to nodes whose row no longer exists; 1 of them is still open.',
};

@Injectable()
export class ScalingFixtureService extends ScalingApiService {
  override rows(): Observable<ClusterScalingRow[]> {
    return of(ROWS);
  }

  override row(clusterId: string): Observable<ClusterScalingRow> {
    return of(ROWS.find((row) => row.clusterId === clusterId) ?? ROWS[0]);
  }

  override cost(): Observable<ScalingCost> {
    return of({
      priced: false,
      says: 'The fixture reads no provider prices, so no cost is shown.',
      unpricedShapes: [],
      scenarios: [],
      ceiling: { monthlyEur: null, nodesWithin: null, stopsBeforeMax: false, says: '' },
      suggestedCeilingEur: null,
    });
  }

  override group(groupId: string): Observable<SectionGroup> {
    return of(GROUPS[groupId] ?? GROUPS['g-prod']);
  }

  override preview(groupId: string): Observable<ScalingPreview> {
    return of(PREVIEWS[groupId] ?? PREVIEWS['g-prod']);
  }

  override decisions(groupId: string): Observable<ScalingDecision[]> {
    return of(DECISIONS[groupId] ?? []);
  }

  override clusterDecisions(clusterId: string): Observable<ScalingDecision[]> {
    const group = ROWS.find((row) => row.clusterId === clusterId)?.groupId;
    return of(group ? (DECISIONS[group] ?? []) : []);
  }

  override outlook(): Observable<ShapeCatalogue> {
    return of(CATALOGUE);
  }

  override history(): Observable<FleetHistory> {
    return of(HISTORY);
  }

  override fleet(): Observable<FleetReading> {
    return of(FLEET);
  }

  /**
   * The fixture keeps the written group in memory for the life of the page, so
   * the form can be driven end to end without an API behind it.
   */
  override createGroup(clusterId: string, body: WriteScalingGroup): Observable<SectionGroup> {
    return of(this.remember('g-written', clusterId, body));
  }

  override updateGroup(groupId: string, body: WriteScalingGroup): Observable<SectionGroup> {
    const existing = GROUPS[groupId] ?? GROUPS['g-prod'];
    return of(this.remember(groupId, existing.clusterId, body));
  }

  override retryPurchase(groupId: string): Observable<SectionGroup> {
    const existing = GROUPS[groupId] ?? GROUPS['g-prod'];
    GROUPS[groupId] = { ...existing, purchaseHeld: null };
    return of(GROUPS[groupId]);
  }

  override setFloor(groupId: string, min: number): Observable<SectionGroup> {
    const existing = GROUPS[groupId] ?? GROUPS['g-prod'];
    GROUPS[groupId] = {
      ...existing,
      bounds: { min, desired: min, max: Math.max(existing.bounds.max, min) },
    };
    return of(GROUPS[groupId]);
  }

  override removalPreview(
    groupId: string,
    proposed: { min?: number; desired?: number },
  ): Observable<RemovalPreview> {
    const group = GROUPS[groupId] ?? GROUPS['g-prod'];
    const fleet = ROWS.find((row) => row.groupId === groupId)?.nodes ?? 3;
    const target = Math.max(
      proposed.desired ?? group.bounds.desired,
      proposed.min ?? group.bounds.min,
    );
    const leaving = Math.max(fleet - target, 0);
    if (!leaving) {
      return of({
        removes: false,
        fleet,
        target,
        leaving,
        node: null,
        shape: null,
        proceeds: false,
        opensMaster: false,
        moves: [],
        waitsFor: [],
        sentence: `Saving changes no machine: the cluster has ${fleet} node(s) and the target is ${target}.`,
        headline: `Saving changes no machine: the cluster has ${fleet} node(s) and the target is ${target}.`,
      });
    }
    return of({
      removes: true,
      fleet,
      target,
      leaving,
      node: 'prod-eu-worker-3',
      shape: 'cx33',
      proceeds: true,
      opensMaster: false,
      moves: [
        { what: 'flui-web', system: true },
        { what: 'storefront', system: false },
        { what: 'billing-api', system: false },
      ],
      waitsFor: [],
      sentence:
        'Saving removes prod-eu-worker-3 (cx33). Started again on another machine: flui-web (Flui), storefront, billing-api.',
      headline: 'Saving removes prod-eu-worker-3 (cx33).',
    });
  }

  override approvePurchase(): Observable<{ did: string }> {
    return of({ did: 'Ordered a machine; it joins once provisioned.' });
  }

  override approveRemoval(_groupId: string, node: string): Observable<{ did: string }> {
    return of({ did: `Draining and removing ${node}.` });
  }

  override deleteGroup(groupId: string): Observable<void> {
    delete GROUPS[groupId];
    return of(undefined);
  }

  private remember(groupId: string, clusterId: string, body: WriteScalingGroup): SectionGroup {
    const base = GROUPS[groupId] ?? GROUPS['g-prod'];
    const written: SectionGroup = {
      ...base,
      id: groupId,
      clusterId,
      name: body.name,
      bounds: body.bounds,
      regions: body.regions ?? base.regions,
      shapes: body.shapes ?? base.shapes,
      strategy: body.strategy ?? base.strategy,
      settleSeconds: body.settleSeconds ?? base.settleSeconds,
      memoryTriggerPercent:
        body.memoryTriggerPercent === undefined
          ? base.memoryTriggerPercent
          : body.memoryTriggerPercent,
      limits: {
        hourlyBillingOnly: body.limits?.hourlyBillingOnly ?? base.limits.hourlyBillingOnly,
        maxMonthlyCost: body.limits?.maxMonthlyCost ?? base.limits.maxMonthlyCost,
      },
      provision: body.provision ?? base.provision,
      standingOrders: body.standingOrders
        ? body.standingOrders.map((order) => ({ ...order, outlook: null, drainable: null }))
        : base.standingOrders,
    };
    GROUPS[groupId] = written;
    return written;
  }
}

export const FIXTURE_OUTLOOK = OUTLOOK;
