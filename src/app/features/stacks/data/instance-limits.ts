import { HttpErrorResponse } from '@angular/common/http';
import { InstanceLimitsDto } from '../../../core/api/model/instanceLimitsDto';
import { InstanceSettingsDto } from '../../../core/api/model/instanceSettingsDto';
import { ProjectInstanceLimitsDto } from '../../../core/api/model/projectInstanceLimitsDto';

export type InstanceLimits = InstanceLimitsDto;
export type InstanceSettings = InstanceSettingsDto;
/** What one project sets for itself: what is left out follows the installation. */
export type ProjectLimits = ProjectInstanceLimitsDto;
export type LimitKey = Exclude<keyof InstanceLimits, 'diskMustHold' | 'openAddresses'>;

/** One limit as a person writes it: the API counts in thousandths of a core and in MiB. */
export interface LimitField {
  readonly key: LimitKey;
  readonly label: string;
  readonly unit: string;
  readonly per: number;
  /** What happens while it is not set. Without this, a number is needed. */
  readonly unset?: string;
}

export const HOW_MANY: readonly LimitField[] = [
  { key: 'perStack', label: 'In one stack', unit: '', per: 1 },
  { key: 'perProject', label: 'In one project', unit: '', per: 1 },
  { key: 'perInstallation', label: 'In this installation', unit: '', per: 1 },
];

export const HOW_MUCH: readonly LimitField[] = [
  { key: 'cpuMillicores', label: 'CPU', unit: 'cores', per: 1000 },
  { key: 'memoryMi', label: 'Memory', unit: 'GiB', per: 1024 },
  { key: 'storageMi', label: 'Volumes', unit: 'GiB', per: 1024 },
  { key: 'maxHours', label: 'Lifetime', unit: 'hours', per: 1 },
  { key: 'sleepAfterHours', label: 'Asleep after', unit: 'hours', per: 1, unset: 'Never' },
];

const FIELDS = [...HOW_MANY, ...HOW_MUCH];
export const OF_A_PROJECT = FIELDS.filter(({ key }) => key !== 'perInstallation');

/** What new limits do to the instances there are: only when they fall asleep follows at once. */
export const onThoseThere = (fields: readonly LimitField[]): string =>
  fields.some(({ key }) => key === 'sleepAfterHours')
    ? 'Instances already there keep theirs, and only fall asleep by the new one.'
    : 'Instances already there stay as they are.';

/** An API older than one of them does not say its range, and refuses it. */
export const knownTo = (
  fields: readonly LimitField[],
  { ranges }: Pick<InstanceSettings, 'ranges'>,
): readonly LimitField[] => fields.filter(({ key }) => ranges[key]);

/** An API older than one of them leaves it out. */
export type LimitSwitches = Pick<InstanceLimits, 'diskMustHold'> &
  Partial<Pick<InstanceLimits, 'openAddresses'>>;

export const OPEN_ADDRESSES = 'Instances anybody can open, without signing in';
export const WHAT_OPEN_MEANS =
  'From then on whoever may make a temporary instance can ask for one whose addresses anybody can open, without a sign-in.';
export const OPEN_ONES_STAY = 'Those open now stay open until their end.';

export type LimitTexts = Record<LimitKey, string>;

const shown = (value: number, { per }: LimitField): string => String(+(value / per).toFixed(3));

/** Empty for a limit that is not set. */
export function textsOf(limits: Partial<InstanceLimits>): LimitTexts {
  return Object.fromEntries(
    FIELDS.map((field) => {
      const value = limits[field.key];
      return [field.key, value == null ? '' : shown(value, field)];
    }),
  ) as LimitTexts;
}

/** In the units of the API, or null when it is not a number the API could take. */
function valueOf(text: string, { per }: LimitField): number | null {
  const typed = text.trim();
  const value = Number(typed) * per;
  const whole = per === 1 ? Number.isInteger(value) : Number.isFinite(value);
  return typed && whole && value >= 0 ? Math.round(value) : null;
}

/** The limits as typed, or null while one of them is not a number the API could take. */
export function limitsFrom(
  texts: LimitTexts,
  switches: LimitSwitches,
  fields: readonly LimitField[] = FIELDS,
): InstanceLimits | null {
  if (fields.some((field) => limitProblem(texts[field.key], field, null))) return null;
  const values = fields.map((field) => [field.key, valueOf(texts[field.key], field)] as const);
  return { ...Object.fromEntries(values), ...switches } as InstanceLimits;
}

/** The ones typed for a project; null when none is, which follows the installation in all. */
export function projectLimitsFrom(
  texts: LimitTexts,
  { diskMustHold, openAddresses }: LimitSwitches,
): ProjectLimits | null {
  const given = OF_A_PROJECT.filter(({ key }) => texts[key].trim()).map((field) => [
    field.key,
    valueOf(texts[field.key], field) ?? undefined,
  ]);
  const limits: ProjectLimits = {
    ...Object.fromEntries(given),
    ...(diskMustHold ? { diskMustHold } : {}),
    ...(openAddresses === false ? { openAddresses } : {}),
  };
  return Object.keys(limits).length ? limits : null;
}

/** What is wrong with a limit as typed. An empty one is only wrong where every limit needs a value. */
export function limitProblem(
  text: string,
  field: LimitField,
  range: { min: number; max: number } | null,
  mayBeEmpty = false,
): string | null {
  if (!text.trim()) return mayBeEmpty || field.unset ? null : 'Write a number.';
  const value = valueOf(text, field);
  if (value === null) return field.per === 1 ? 'Write a whole number.' : 'Write a number.';
  if (range && value < range.min) return `At least ${shown(range.min, field)}.`;
  if (range && value > range.max) return `At most ${shown(range.max, field)}.`;
  return null;
}

/** A project keeps what it had above a limit the installation lowered since. */
export const withoutEffect = (
  fields: readonly LimitField[],
  texts: LimitTexts,
  installation: InstanceLimits,
): Partial<Record<LimitKey, string>> =>
  Object.fromEntries(
    fields.flatMap((field) => {
      const most = installation[field.key];
      return most != null && (valueOf(texts[field.key], field) ?? 0) > most
        ? [[field.key, `Above the ${shown(most, field)} of the installation: it has no effect.`]]
        : [];
    }),
  );

export function defaultHint(field: LimitField, defaults: InstanceLimits): string {
  const value = defaults[field.key];
  if (value == null) return `Without visits. Empty: ${field.unset?.toLowerCase()}`;
  return `Default: ${shown(value, field)}`;
}

/** Only the limits, without what the settings carry beside them. */
export function sameLimits(one: InstanceLimits, other: InstanceLimits): boolean {
  return (
    one.diskMustHold === other.diskMustHold &&
    !!one.openAddresses === !!other.openAddresses &&
    FIELDS.every(({ key }) => (one[key] ?? null) === (other[key] ?? null))
  );
}

const OUT_OF_RANGE = /^(\w+) must not be (greater|less) than (\d+)$/;
const ABOVE_INSTALLATION = /^(\w+) cannot be above (\d+), the limit of this installation\.$/;

/** The API names its own fields and units in a refusal: they are said here as they are on screen. */
export function limitsErrorText(error: unknown): string {
  const answered = error instanceof HttpErrorResponse ? error : null;
  if (answered?.status === 0) return 'Flui could not be reached. Try again.';
  if (answered?.status === 403) return 'You may not change these limits.';
  const said = (answered?.error as { message?: unknown } | null)?.message;
  const messages = (Array.isArray(said) ? said : [said]).filter((m) => typeof m === 'string');
  if (!messages.length) return 'The limits could not be saved. Try again.';
  return messages.map(inWordsOnScreen).join(' ');
}

function inWordsOnScreen(message: string): string {
  const range = OUT_OF_RANGE.exec(message);
  const above = ABOVE_INSTALLATION.exec(message);
  const field = FIELDS.find((f) => f.key === (range ?? above)?.[1]);
  if (!field) return message;
  const amount = (value: string) => `${shown(Number(value), field)} ${field.unit}`.trim();
  if (above) return `${field.label}: at most ${amount(above[2])}, the limit of this installation.`;
  return `${field.label}: at ${range![2] === 'greater' ? 'most' : 'least'} ${amount(range![3])}.`;
}
