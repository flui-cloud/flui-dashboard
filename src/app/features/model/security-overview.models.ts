export type SecurityState = 'ok' | 'attention' | 'act' | 'not-set-up';

export type ExposureFix = 'platform-update' | 'flui' | 'upstream' | 'none';

export interface ExposureItem {
  component: string;
  group: 'platform' | 'system' | 'catalog' | 'customer';
  image: string;
  running: string;
  clusters: string[];
  exploited: number;
  critical: number;
  criticalWithFix: number;
  fix: ExposureFix;
  fixVersion: string | null;
  open: boolean;
}

export interface ExposureBlock {
  state: SecurityState;
  reason: string;
  findingsAt: string | null;
  exploited: number;
  exploitedImages: number;
  criticalWithFix: number;
  update: { version: string; fixes: number } | null;
  notAssessed: number;
  unreachableClusters: string[];
  items: ExposureItem[];
}

export interface NodeHygiene {
  cluster: string;
  node: string;
  securityUpdates: boolean | null;
  rebootRequired: boolean | null;
  rebootPendingSince: string | null;
  rebootAt: string | null;
  rebootOverdue: boolean;
  k3s: string | null;
  k3sBehind: boolean;
}

export interface NodesBlock {
  state: SecurityState;
  reason: string;
  releaseK3s: string;
  sshCaSince: string | null;
  unreachableClusters: string[];
  items: NodeHygiene[];
}

export interface PermanentGrant {
  id: string;
  action: string;
  sentence: string;
  since: string;
  lastUsedAt: string | null;
}

export interface AccessBlock {
  state: SecurityState;
  reason: string;
  grantedPermanently: PermanentGrant[];
  canRevoke: boolean;
  pendingRequests: number;
  temporaryGrants: number;
  sshAlerts: SecurityState;
  signIns: NodeSignIns;
  canMarkKnown: boolean;
}

export interface SignInWithoutCertificate {
  cluster: string;
  node: string;
  user: string;
  address: string;
  at: string;
  open: boolean;
}

export interface NewAddress {
  id: string;
  cluster: string;
  node: string;
  user: string;
  address: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface RepeatedFailures {
  cluster: string;
  node: string;
  since: string;
}

export interface NodeSignIns {
  withoutCertificate: SignInWithoutCertificate[];
  newAddresses: NewAddress[];
  failedAttempts: RepeatedFailures[];
}

/** The API leaves out every block the caller may not see. */
export interface SecurityOverview {
  state: SecurityState;
  checkedAt: string;
  release: string;
  clusters?: number;
  nodes?: number;
  exposure?: ExposureBlock;
  nodeHygiene?: NodesBlock;
  runtime?: { state: SecurityState; reason: string };
  access?: AccessBlock;
}
