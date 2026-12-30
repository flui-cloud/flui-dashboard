import type { ComponentFixture } from '@angular/core/testing';
import type { StopOriginalDto } from '../../../core/api/model/stopOriginalDto';
import type { Clone, ClonePlan, InstanceDetail, InstancePlan } from '../data/copies.service';
import type { OriginChoice } from '../data/data-origin';
import type { RealData, RealDataPlan } from '../data/real-data';
import type { InstanceSettings } from '../data/instance-limits';

export const LIMITS = {
  perStack: 3,
  perProject: 5,
  perInstallation: 10,
  cpuMillicores: 4000,
  memoryMi: 8192,
  storageMi: 20480,
  maxHours: 336,
  diskMustHold: false,
  sleepAfterHours: null,
  openAddresses: false,
};

export const testSettings = (over: Partial<InstanceSettings> = {}): InstanceSettings => ({
  ...LIMITS,
  defaults: LIMITS,
  ranges: {
    perStack: { min: 0, max: 100 },
    perProject: { min: 0, max: 200 },
    perInstallation: { min: 0, max: 500 },
    cpuMillicores: { min: 100, max: 256000 },
    memoryMi: { min: 128, max: 1048576 },
    storageMi: { min: 0, max: 10485760 },
    maxHours: { min: 1, max: 2160 },
    sleepAfterHours: { min: 1, max: 336 },
  },
  defaultHours: 72,
  ...over,
});

/** Notes that only explain. */
const quiet = (notes: string[] = []): InstancePlan['noted'] =>
  notes.map((message) => ({ code: 'left_out', message }));

/** Notes of an answer, each with what it is about. */
export const testNoted = (
  ...noted: [InstancePlan['noted'][number]['code'], string][]
): Pick<InstancePlan, 'notes' | 'noted'> => ({
  notes: noted.map(([, message]) => message),
  noted: noted.map(([code, message]) => ({ code, message })),
});

const PLAN = {
  possible: true,
  takenAt: '2026-12-27T10:00:00Z',
  fingerprint: 'f',
  creates: [
    {
      name: 'api',
      slug: 'api',
      title: 'api',
      from: 'current' as const,
      version: 'sha256:aa',
      toBuild: false,
      volumes: [],
      startsWith: null,
      scheduledJobs: [],
      addresses: [],
      opensToInternet: false,
    },
  ],
  shares: [],
  generated: [],
  needed: [],
  toConfirm: [],
  copiedAsIs: [],
  afterAddress: [],
  refused: [],
  taken: [],
  notes: [],
  noted: [],
  closedNetwork: false,
  clusterId: 'c1',
  need: { cpuMillicores: 500, memoryMi: 512, storageMi: 0 },
  room: 'now' as const,
  blocked: [],
};

export const testInstancePlan = (over: Partial<InstancePlan> = {}): InstancePlan => ({
  ...PLAN,
  kind: 'instance',
  expiresAt: '2026-12-30T10:00:00Z',
  limits: LIMITS,
  counted: { stack: 1, project: 1, installation: 2 },
  existingInstanceId: null,
  network: { mode: 'open', means: 'It can reach the internet.', closedBecause: null },
  signIn: true,
  usedByAnybody: [],
  noted: quiet(over.notes),
  ...over,
});

export const testChoice = (over: Partial<OriginChoice> = {}): OriginChoice => ({
  component: 'db',
  engine: 'postgres',
  use: 'copy',
  confirm: null,
  onlyStopped: false,
  stopRefused: null,
  uses: ['copy', 'empty'],
  origins: ['live'],
  backups: [],
  moments: false,
  ...over,
});

export const testStop = (over: Partial<StopOriginalDto> = {}): StopOriginalDto => ({
  possible: true,
  minutes: 4,
  mostMinutes: 15,
  applications: ['web', 'api'],
  reason: null,
  notes: ['It begins only once everything else is ready.'],
  noted: quiet(over.notes ?? ['It begins only once everything else is ready.']),
  ...over,
});

export const testRealPlan = (over: Partial<RealDataPlan> = {}): RealDataPlan => ({
  choices: [testChoice(), testChoice({ component: 'cache', engine: 'redis', use: 'empty' })],
  databases: [
    {
      name: 'db',
      engine: 'postgres',
      database: 'shop',
      version: '17',
      tables: 12,
      bytes: 5 * 1024 ** 3,
      neededBytes: 7 * 1024 ** 3,
      roomBytes: 10 * 1024 ** 3,
      anonymizedBy: ['anonymize of "api"'],
      backup: null,
    },
  ],
  startsEmpty: ['cache'],
  dataKeys: [],
  notAnonymized: [],
  uncheckedBackups: [],
  stop: null,
  refused: [],
  notes: ['The data is read from the running original in one go.'],
  noted: quiet(over.notes ?? ['The data is read from the running original in one go.']),
  confirm: 'Shop',
  ...over,
});

export const testRealData = (over: Partial<RealData> = {}): RealData => ({
  askedAt: '2026-12-27T10:00:00Z',
  copiedAt: '2026-12-27T10:05:00Z',
  state: 'ready',
  choices: [{ component: 'db', use: 'copy' }],
  saved: false,
  databases: [{ name: 'db', checkedBy: [{ component: 'api', step: 'anonymize' }] }],
  notAnonymized: false,
  originalStopped: null,
  ...over,
});

export const testClonePlan = (over: Partial<ClonePlan> = {}): ClonePlan => ({
  ...PLAN,
  kind: 'clone',
  projectId: 'p1',
  reachesOriginal: false,
  noted: quiet(over.notes),
  ...over,
});

export const testData = (over: Partial<InstanceDetail['data']> = {}): InstanceDetail['data'] => ({
  steps: [],
  notes: [],
  savedAt: null,
  saveMinutes: null,
  restoreMinutes: null,
  notKept: [],
  ...over,
});

type LastBackup = NonNullable<InstanceDetail['lastBackup']>;

export const testInstance = (over: Partial<InstanceDetail> = {}): InstanceDetail => ({
  id: 'i1',
  name: 'Shop (a1b2c3)',
  code: 'a1b2c3',
  stackId: 's1',
  projectId: 'p1',
  clusterId: 'c1',
  state: 'ready',
  waitingForRoom: false,
  lastError: null,
  addresses: null,
  origin: {} as InstanceDetail['origin'],
  originKey: null,
  requestedBy: null,
  versions: [],
  createdAt: '2026-12-27T10:00:00Z',
  expiresAt: new Date(Date.now() + 50 * 3_600_000).toISOString(),
  goesAwayAt: over.expiresAt ?? new Date(Date.now() + 50 * 3_600_000).toISOString(),
  network: { mode: 'open', means: 'It can reach the internet.' },
  signIn: true,
  usedByAnybody: [],
  lastBackup: null,
  latestExpiry: new Date(Date.now() + 300 * 3_600_000).toISOString(),
  removalAskedAt: null,
  removedAt: null,
  asleep: null,
  fallsAsleepAt: null,
  realData: null,
  remains: [],
  attempt: null,
  components: [{ applicationId: 'a1', name: 'web', status: 'running' }],
  data: testData(),
  newBackups: [],
  ...over,
});

export const testClone = (over: Partial<Clone> = {}): Clone => ({
  stackId: 's2',
  projectId: 'p1',
  clusterId: 'c1',
  name: 'Shop copy',
  state: 'making',
  copyOf: 'Shop',
  reachesOriginal: true,
  operationId: null,
  progress: 40,
  waitingFor: ['api'],
  trouble: null,
  error: null,
  realData: null,
  steps: [],
  copiesDataAgain: false,
  components: [],
  ...over,
});

/** For pages that keep reading while something moves: their timer never lets them settle. */
export async function answered(fixture: ComponentFixture<unknown>): Promise<void> {
  for (let turn = 0; turn < 3; turn++) {
    await new Promise((done) => setTimeout(done));
    fixture.detectChanges();
  }
}

export const testLastBackup = (over: Partial<LastBackup> = {}): LastBackup => ({
  state: 'blocked',
  reason: 'The storage "backups-eu" did not answer.',
  databases: [{ name: 'db', destination: 'backups-eu', stored: false }],
  automatic: false,
  ...over,
});
