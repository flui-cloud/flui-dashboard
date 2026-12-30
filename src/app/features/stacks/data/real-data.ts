import { DataKeyChoiceDto } from '../../../core/api/model/dataKeyChoiceDto';
import { RealDataPlanDto } from '../../../core/api/model/realDataPlanDto';
import { StackInstanceRealDataDto } from '../../../core/api/model/stackInstanceRealDataDto';
import type { StatusTone } from '../../../ui/primitives/status';
import type { Clone, Instance } from './copies.service';
import { OriginChoice, momentOfData, whyNoBackup } from './data-origin';
import { moment } from './instance-view';

export type RealDataPlan = RealDataPlanDto;
export type DataKey = RealDataPlan['dataKeys'][number];
export type DataKeyUse = DataKeyChoiceDto.UseEnum;
export type RealData = StackInstanceRealDataDto;
/** Left out by an API from before the data of the original could be copied. */
export type Held = { realData?: RealData | null; state: Instance['state'] | Clone['state'] };

export interface Mark {
  readonly tone: StatusTone;
  readonly label: string;
}

const OUTSIDE = new Set<RealData['state']>(['waiting', 'cleared', 'saved', 'gone']);

/** Of a state a newer Flui gave it, nobody can say here that there is no such data in it. */
export const isInside = ({ state }: RealData): boolean => !OUTSIDE.has(state);

/** What says, wherever a copy is named, that data of the original is or may be in it, what was saved included. */
export function realDataMark({ realData, state }: Held): Mark | null {
  if (!realData || state === 'removed' || !(isInside(realData) || realData.saved)) return null;
  return markOf(realData);
}

export const markOf = ({ notAnonymized }: Pick<RealData, 'notAnonymized'>): Mark =>
  notAnonymized
    ? { tone: 'error', label: 'Real data, not anonymized' }
    : { tone: 'warning', label: 'Real data' };

/** How far the copy is, for one that is not in use yet or no longer there. */
const STAGES: Record<RealData['state'], string> = {
  waiting: 'Not copied yet.',
  copying: 'Being copied. No address answers meanwhile.',
  preparing: 'Copied. The steps of flui.yaml run on it, and no address answers meanwhile.',
  ready: '',
  clearing: 'The copy failed and is being removed. Some of it may still be there.',
  cleared: 'What was copied was removed.',
  saved: 'What was saved of it is still there, and goes with the instance.',
  gone: 'Other data took its place.',
};

const ALSO_SAVED = 'What was saved before an update holds it too, and goes with the instance.';

export function stageText({ state, copiedAt, saved }: RealData): string {
  const stage =
    state === 'ready' && copiedAt ? `Copied on ${moment(copiedAt)}.` : (STAGES[state] ?? '');
  return saved && state !== 'saved' ? `${stage} ${ALSO_SAVED}`.trim() : stage;
}

const UNFINISHED = new Set<RealData['state']>(['copying', 'preparing', 'clearing']);

/** Flui knows which steps say they anonymize and passed their own check, and nothing more of the data. */
export function checkedText(
  { state }: Pick<RealData, 'state'>,
  { checkedBy }: RealData['databases'][number],
): string {
  if (checkedBy.length) {
    const steps = checkedBy.map((c) => `${c.step} of ${c.component}`).join(', ');
    return `declared as anonymizing and checked by ${steps}`;
  }
  return UNFINISHED.has(state) ? 'as it is in the original for now' : 'as it is in the original';
}

/** Why something that copies data is not for whoever is looking, in words that say who can change it. */
export const needsDataRole = (what: string): string =>
  `${what}: it takes a role that allows copying data. Ask an administrator.`;

/** What an entry of the list of a component stands for: whether it is copied, and from where. */
export type DataSource = 'copy' | 'backup' | 'fresh' | 'empty';
/** What a person can do instead, where data cannot be copied as it was chosen. */
export const INSTEAD: Record<DataSource, string> = {
  copy: 'Copy it as it is now',
  backup: 'Use a backup',
  fresh: 'Take a new backup',
  empty: 'Start it empty',
};
export interface SourceOption {
  readonly source: DataSource;
  readonly label: string;
}

const PLAIN = { copy: 'Copied', empty: 'Starts empty' };
const STOPPED = { ...PLAIN, copy: 'Copied, original stopped' };
const USES: Partial<Record<string, typeof PLAIN>> = {
  messages: { copy: 'With its messages', empty: 'Without its messages' },
  secrets: { copy: 'With its secrets', empty: 'Without its secrets' },
  approximate: { copy: 'With its files', empty: 'Without its files' },
};

const PAST: Record<'backup' | 'fresh', string> = {
  backup: 'Copied from a backup',
  fresh: 'Copied from a new backup',
};

const sourceOf = ({ use, from, fresh }: OriginChoice): DataSource => {
  if (use !== 'copy' || from !== 'backup') return use;
  return fresh ? 'fresh' : 'backup';
};

/** Files Flui does not recognise, which are copied only with the original stopped. */
export const stoppedFor = ({ choices }: RealDataPlan): string[] =>
  choices.filter((c) => c.onlyStopped && c.use === 'copy').map((c) => c.component);

function sourcesOf(choice: OriginChoice): SourceOption[] {
  const { confirm, uses, origins, backups, newBackup, onlyStopped, stopRefused } = choice;
  const words = onlyStopped ? STOPPED : (USES[confirm ?? ''] ?? PLAIN);
  const isPast = origins.includes('backup');
  const current = sourceOf(choice);
  const offered: Record<DataSource, boolean> = {
    copy: uses.includes('copy') && origins.includes('live') && !stopRefused,
    backup: uses.includes('copy') && backups.length > 0,
    fresh: uses.includes('copy') && isPast && newBackup?.possible !== false,
    empty: uses.includes('empty'),
  };
  const labels = {
    ...words,
    ...PAST,
    ...(isPast ? { copy: 'Copied as it is now' } : {}),
    ...(backups.length || choice.artifactId ? {} : { backup: 'Not chosen yet' }),
  };
  return (['copy', 'backup', 'fresh', 'empty'] as const)
    .filter((source) => offered[source] || source === current)
    .map((source) => ({ source, label: labels[source] }));
}

/** Each component whose data can be copied, with what is known of it when it would be. */
export const dataRows = (plan: RealDataPlan) => {
  const { choices, databases, refused } = plan;
  return choices.map((choice) => {
    const database =
      choice.use === 'copy' ? databases.find((d) => d.name === choice.component) : undefined;
    const reasons =
      choice.use === 'copy' ? refused.filter((r) => r.component === choice.component) : [];
    return {
      choice,
      database,
      source: sourceOf(choice),
      sources: sourcesOf(choice),
      notStopped:
        choice.use === 'empty' && choice.uses.includes('copy') ? choice.stopRefused : null,
      refused: reasons,
      noBackup: whyNoBackup(choice).filter((why) => !reasons.some((r) => r.reason === why)),
      moment: momentOfData(choice, database?.backup),
    };
  });
};

export const neverCopied = ({ choices, startsEmpty }: RealDataPlan): string[] =>
  startsEmpty.filter((name) => !choices.some((c) => c.component === name));

export const KEY_USES: Record<DataKeyUse, { title: string; what: string }> = {
  new: {
    title: 'A new key',
    what: 'What was encrypted with the old key can no longer be read.',
  },
  reencrypt: {
    title: 'A new key, and the data written again with it',
    what: 'The commands of flui.yaml get the old key once.',
  },
  original: {
    title: 'The key of the original',
    what: 'Whoever can read the copy can read what this key protects.',
  },
};

/** An instance that is there keeps the key it was made with: at most its data is written again. */
export function usesFor({ use }: DataKey, there: boolean): DataKeyUse[] {
  if (!there) return ['new', 'reencrypt', 'original'];
  return use === 'original' ? ['original'] : ['new', 'reencrypt'];
}
