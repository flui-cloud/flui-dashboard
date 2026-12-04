import { ExposureItem, NodeHygiene, SecurityOverview } from '../../model/security-overview.models';

export function exposureItem(over: Partial<ExposureItem> = {}): ExposureItem {
  return {
    component: 'grafana',
    group: 'platform',
    image: 'grafana/grafana:13.0.1',
    running: '13.0.1',
    clusters: ['control'],
    exploited: 0,
    critical: 2,
    criticalWithFix: 2,
    fix: 'upstream',
    fixVersion: null,
    open: false,
    ...over,
  };
}

export function nodeHygiene(over: Partial<NodeHygiene> = {}): NodeHygiene {
  return {
    cluster: 'control',
    node: 'master-1',
    securityUpdates: true,
    rebootRequired: false,
    rebootPendingSince: null,
    rebootAt: null,
    rebootOverdue: false,
    k3s: 'v1.35.10+k3s1',
    k3sBehind: false,
    ...over,
  };
}

export function securityOverview(over: Partial<SecurityOverview> = {}): SecurityOverview {
  return {
    state: 'act',
    checkedAt: '2026-12-03T20:00:00.000Z',
    release: '0.16.0-rc.5',
    clusters: 2,
    nodes: 3,
    exposure: {
      state: 'act',
      reason: 'Flui 0.16.0 fixes 1 of the images that run',
      findingsAt: '2026-12-03T18:37:54.840Z',
      exploited: 1,
      exploitedImages: 1,
      criticalWithFix: 2,
      update: { version: '0.16.0', fixes: 1 },
      notAssessed: 0,
      unreachableClusters: [],
      items: [
        exposureItem({ fix: 'platform-update', fixVersion: '0.16.0', open: true, exploited: 1 }),
        exposureItem({ component: 'drbd', fix: 'none', criticalWithFix: 0 }),
      ],
    },
    access: {
      state: 'attention',
      reason: 'Your agents may run 1 action without asking',
      grantedPermanently: [
        {
          id: 'c1',
          action: 'POST /applications/:id/deploy',
          sentence: 'deploy an image to shop-api',
          since: '2026-11-12T10:00:00.000Z',
          lastUsedAt: null,
        },
      ],
      canRevoke: true,
      pendingRequests: 1,
      temporaryGrants: 0,
      sshAlerts: 'attention',
      signIns: {
        withoutCertificate: [],
        newAddresses: [
          {
            id: 'a1',
            cluster: 'control',
            node: 'control-master',
            user: 'root',
            address: '203.0.113.7',
            firstSeenAt: '2026-12-04T16:00:00.000Z',
            lastSeenAt: '2026-12-04T16:10:00.000Z',
          },
        ],
        failedAttempts: [],
      },
      canMarkKnown: true,
    },
    runtime: { state: 'not-set-up', reason: 'Runtime detection is not set up' },
    nodeHygiene: {
      state: 'ok',
      reason: '1 node reboots in the maintenance window of 2026-12-09 22:00 UTC',
      releaseK3s: 'v1.35.10+k3s1',
      sshCaSince: '2026-12-02T08:00:00.000Z',
      unreachableClusters: [],
      items: [
        nodeHygiene(),
        nodeHygiene({
          node: 'worker-1',
          rebootRequired: true,
          rebootPendingSince: '2026-12-02T08:00:00.000Z',
          rebootAt: '2026-12-09T22:00:00.000Z',
        }),
      ],
    },
    ...over,
  };
}
