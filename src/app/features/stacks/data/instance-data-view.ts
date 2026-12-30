import type { StackInstanceDataDto } from '../../../core/api/model/stackInstanceDataDto';
import type { StackInstanceDataStepDto } from '../../../core/api/model/stackInstanceDataStepDto';
import type { StatusTone } from '../../../ui/primitives/status';
import { formatDuration } from '../../model/backup-activity';
import { counted, moment } from './instance-view';

export type DataOfInstance = StackInstanceDataDto;

export interface DataStepView {
  readonly key: string;
  readonly label: string;
  readonly component: string;
  readonly tone: StatusTone;
  readonly state: string;
  readonly time: string;
  readonly reason: string | null;
  /** Null when it printed nothing, or when who is looking may not read it. */
  readonly log: string | null;
  /** What came along and what did not is said there, for a person to finish. */
  readonly tells: boolean;
}

const STATES: Record<
  StackInstanceDataStepDto.StateEnum,
  Pick<DataStepView, 'tone'> & { label: string }
> = {
  starting: { tone: 'progress', label: 'Starting' },
  running: { tone: 'progress', label: 'Running' },
  done: { tone: 'success', label: 'Done' },
  failed: { tone: 'error', label: 'Failed' },
};

/** Saving and putting back are done by Flui, so the name the API gives them says nothing to a person. */
function labelOf({ what, name }: StackInstanceDataStepDto): string {
  if (what === 'save') return 'Save a volume';
  if (what === 'restore') return 'Restore a volume';
  if (what === 'copy') return 'Copy the data of the original';
  if (what === 'definitions') return 'What is set up in it';
  return what === 'verify' ? `Check of ${name}` : name;
}

export function dataSteps({ steps }: StackInstanceDataDto): DataStepView[] {
  return steps.map((step, at) => {
    const { tone, label } = STATES[step.state] ?? { tone: 'neutral', label: step.state };
    const wentOn = step.state === 'failed' && step.optional;
    return {
      key: `${at}:${step.startedAt}`,
      label: labelOf(step),
      component: step.component,
      tone: wentOn ? 'warning' : tone,
      state: wentOn ? 'Failed, optional' : label,
      time: step.endedAt
        ? formatDuration((Date.parse(step.endedAt) - Date.parse(step.startedAt)) / 1000)
        : `Since ${moment(step.startedAt)}`,
      reason: step.reason,
      log: step.log?.trim() ? step.log : null,
      tells: step.what === 'definitions' || step.what === 'copy',
    };
  });
}

export const saysSomething = ({ steps, notes, savedAt }: StackInstanceDataDto): boolean =>
  steps.length > 0 || notes.length > 0 || !!savedAt;

/** Of a permanent copy, which saves and puts back nothing. */
export const stepsAlone = (steps: StackInstanceDataDto['steps']): StackInstanceDataDto => ({
  steps,
  notes: [],
  savedAt: null,
  saveMinutes: null,
  restoreMinutes: null,
  notKept: [],
});

export const keepsNothing = 'Everything written in this instance is lost.';

const aboutMinutes = (minutes: number): string => `about ${counted(minutes, 'minute')}`;

/** Said before anything stops: for how long, as far as it is known. */
export const stopsToSave = ({ saveMinutes }: StackInstanceDataDto): string =>
  saveMinutes === null
    ? 'For how long? Flui measures it before anything stops, and refuses above an hour.'
    : `For ${aboutMinutes(saveMinutes)}, as last measured.`;

export const backTo = ({ savedAt }: StackInstanceDataDto): string =>
  `What was written since ${moment(savedAt!)} is lost.`;

/** What goes with it, for who asks. */
export function backToMeans({ restoreMinutes, notKept }: StackInstanceDataDto): string[] {
  const time = restoreMinutes === null ? '' : `, for ${aboutMinutes(restoreMinutes)}`;
  return [
    'Its components go back to the versions that ran then.',
    `All of it stops meanwhile${time}.`,
    ...notKept,
  ];
}

export const goesBack = (data: StackInstanceDataDto): string =>
  [backTo(data), ...backToMeans(data).map((line) => `• ${line}`)].join('\n');
