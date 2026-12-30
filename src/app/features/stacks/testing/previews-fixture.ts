import type { Previews, PreviewsPlan, PullRequest, SavedPreviews } from '../data/previews.service';

export const OFF: Previews = {
  create: false,
  update: false,
  remove: false,
  recreate: false,
  comment: false,
  hours: null,
  removeAfterHours: null,
  onForcePush: 'keep',
  lastBackup: false,
  clusterId: null,
  actsAs: null,
  forks: null,
  problem: null,
  components: [
    {
      applicationId: 'api',
      component: 'api',
      workflow: 'missing',
      repository: 'acme/api',
      reason: 'Its repository has no workflow for pull requests yet.',
    },
    {
      applicationId: 'db',
      component: 'db',
      workflow: 'not_possible',
      repository: null,
      reason: 'It comes from the catalog.',
    },
  ],
  pullRequests: [],
};

export const testPreviews = (over: Partial<Previews> = {}): Previews => ({
  ...OFF,
  create: true,
  update: true,
  remove: true,
  actsAs: 'me',
  components: [
    { ...OFF.components[0], workflow: 'installed', reason: null },
    { ...OFF.components[1] },
  ],
  ...over,
});

export const testPullRequest = (over: Partial<PullRequest> = {}): PullRequest => ({
  repository: 'acme/api',
  number: 12,
  fork: false,
  commit: '4f1c2e9aa0b1c2d3e4f5',
  state: 'watched',
  note: null,
  instanceId: 'i1',
  goesAwayAt: null,
  ...over,
});

type Gone = NonNullable<PreviewsPlan['removesNow']>[number];

/** One whose pull request is closed, and which goes as soon as the settings are saved. */
export const testGone = (number: number, over: Partial<Gone> = {}): Gone => ({
  repository: 'acme/web',
  number,
  instanceId: `i${number}`,
  name: `Shop (${number})`,
  backedUp: false,
  notBackedUpBecause: null,
  stays: false,
  ...over,
});

/** As an API answers that says nothing of its backup. */
export const testOlderGone = (number: number): Gone => {
  const older: Partial<Gone> = testGone(number);
  delete older.backedUp;
  delete older.notBackedUpBecause;
  delete older.stays;
  return older as Gone;
};

/** Notes of which nothing has to be seen at once. */
const quiet = (notes: string[] = []): PreviewsPlan['noted'] =>
  notes.map((message) => ({ code: 'in_your_name', message }));

export const testPreviewsPlan = (over: Partial<PreviewsPlan> = {}): PreviewsPlan => ({
  create: true,
  update: false,
  remove: false,
  recreate: false,
  comment: false,
  hours: null,
  removeAfterHours: null,
  onForcePush: 'keep',
  lastBackup: false,
  clusterId: null,
  actsAs: 'me',
  adds: [],
  takesAway: [],
  blocked: [],
  copiedAsIs: [],
  toConfirm: [],
  needed: [],
  removesNow: [],
  notes: [],
  noted: quiet(over.notes),
  ...over,
});

export const testSaved = (over: Partial<SavedPreviews> = {}): SavedPreviews => ({
  ...testPreviews(),
  changed: [],
  removesNow: [],
  notes: [],
  noted: quiet(over.notes),
  ...over,
});
