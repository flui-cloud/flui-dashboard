import type { Previews, PreviewsRequest } from './previews.service';
import { without } from './without';

export type PreviewSwitch = 'create' | 'update' | 'remove' | 'recreate' | 'comment';

export const SWITCHES: readonly {
  readonly key: PreviewSwitch;
  readonly label: string;
  readonly hint?: string;
}[] = [
  { key: 'create', label: 'Make an instance when one is opened' },
  { key: 'update', label: 'Update it on new commits' },
  { key: 'remove', label: 'Remove it when closed', hint: 'With its data.' },
  { key: 'recreate', label: 'Make it again when reopened' },
  {
    key: 'comment',
    label: 'Comment on the pull request',
    hint: 'Whoever reads the repository reads it.',
  },
];

/** What is done to the repository of one component. Those left alone are not in the draft. */
export type WorkflowChange = 'setUp' | 'takeAway';
export type Delivery = NonNullable<PreviewsRequest['delivery']>;
/** What the API answers beside the settings, for it alone to say. */
const NOT_SETTINGS = ['actsAs', 'forks', 'problem', 'components', 'pullRequests'] as const;
type Answered = Pick<Previews, (typeof NOT_SETTINGS)[number]>;
/** Also one this dashboard does not know yet: saving replaces them all, so none may get lost. */
export type PreviewSettings = Omit<Previews, keyof Answered>;

export interface PreviewsDraft extends PreviewSettings {
  readonly workflows: Readonly<Record<string, WorkflowChange>>;
  readonly delivery: Delivery;
}

type Switches = Pick<Previews, PreviewSwitch>;

export const isOn = (settings: Switches): boolean => SWITCHES.some(({ key }) => settings[key]);

export const settingsOf = (now: Previews): PreviewSettings => without(now, NOT_SETTINGS);

export const draftOf = (now: Previews): PreviewsDraft => ({
  ...settingsOf(now),
  workflows: {},
  delivery: 'push',
});

const named = ({ workflows }: PreviewsDraft, change: WorkflowChange): string[] =>
  Object.keys(workflows).filter((component) => workflows[component] === change);

export const touchesRepositories = ({ workflows }: PreviewsDraft): boolean =>
  Object.keys(workflows).length > 0;

/** All of it every time: the API takes what is not said for off. */
export function requestOf(draft: PreviewsDraft): PreviewsRequest {
  const { delivery, hours, clusterId } = draft;
  const settings = without(draft, [
    'workflows',
    'delivery',
    'hours',
    'clusterId',
    ...(isOn(draft) ? [] : (['lastBackup'] as const)),
  ]);
  const setUp = named(draft, 'setUp');
  const takeAway = named(draft, 'takeAway');
  return {
    ...settings,
    ...(settings.remove ? {} : withoutWait(settings)),
    ...(hours ? { hours } : {}),
    ...(clusterId ? { clusterId } : {}),
    ...(setUp.length ? { setUp } : {}),
    ...(takeAway.length ? { takeAway } : {}),
    ...(touchesRepositories(draft) ? { delivery } : {}),
  };
}

/** Nothing waits for a removal that is off. An older API knows no wait. */
const withoutWait = ({ removeAfterHours }: Partial<PreviewSettings>): Partial<PreviewsRequest> =>
  removeAfterHours === undefined ? {} : { removeAfterHours: null };

const asText = (settings: PreviewSettings): string =>
  JSON.stringify(Object.entries(settings).sort(([a], [b]) => a.localeCompare(b)));

export const sameSettings = (a: PreviewSettings, b: PreviewSettings): boolean =>
  asText(a) === asText(b);

/** Whether the draft says something else than what was read, the repositories aside. */
export const differsFrom = (read: Previews, draft: PreviewsDraft): boolean =>
  !sameSettings(settingsOf(read), without(draft, ['workflows', 'delivery']));

/** Somebody else saved them since they were read. The API keeps no version, so it is what they say that tells. */
export const changedSince = (read: Previews, now: Previews): boolean =>
  !sameSettings(settingsOf(read), settingsOf(now)) || read.actsAs !== now.actsAs;
