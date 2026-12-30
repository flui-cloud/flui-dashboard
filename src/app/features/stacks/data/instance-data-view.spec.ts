import { pullRequestState, workflowState } from './previews-view';
import { realDataMark, stageText } from './real-data';
import type { StackInstanceDataStepDto } from '../../../core/api/model/stackInstanceDataStepDto';
import { testData, testRealData } from '../testing/copy-fixture';
import { dataSteps, goesBack, saysSomething, stopsToSave, stepsAlone } from './instance-data-view';

const step = (over: Partial<StackInstanceDataStepDto>): StackInstanceDataStepDto => ({
  component: 'db',
  name: 'flui-20261227',
  what: 'step',
  on: null,
  state: 'done',
  optional: false,
  startedAt: '2026-12-27T10:00:00Z',
  endedAt: '2026-12-27T10:00:12Z',
  reason: null,
  log: null,
  ...over,
});
const view = (over: Partial<StackInstanceDataStepDto>) =>
  dataSteps(testData({ steps: [step(over)] }))[0];

const STEP_OF_LATER = {
  component: 'api',
  name: 'load',
  what: 'step' as const,
  on: null,
  optional: false,
  startedAt: '2026-12-27T10:00:00Z',
  endedAt: null,
  reason: null,
  log: null,
};

describe('what ran on the data of an instance', () => {
  it('names what Flui did by itself in words, not with the name it gave it', () => {
    expect(view({ what: 'save' }).label).toBe('Save a volume');
    expect(view({ what: 'restore' }).label).toBe('Restore a volume');
    expect(view({ what: 'definitions' })).toEqual(
      jasmine.objectContaining({ label: 'What is set up in it', tells: true }),
    );
    expect(view({ what: 'copy' })).toEqual(
      jasmine.objectContaining({ label: 'Copy the data of the original', tells: true }),
    );
    expect(view({ what: 'verify', name: 'migrate' }).label).toBe('Check of migrate');
  });

  it('says how long it took, or since when it runs', () => {
    expect(view({}).time).toBe('12 s');
    expect(view({ state: 'running', endedAt: null }).time).toContain('Since 27 Dec');
  });

  it('tells a failure that stopped nothing from one that did', () => {
    expect(view({ state: 'failed' }).tone).toBe('error');
    expect(view({ state: 'failed', optional: true })).toEqual(
      jasmine.objectContaining({ tone: 'warning', state: 'Failed, optional' }),
    );
  });

  it('has something to say only with steps, notes or saved data', () => {
    expect(saysSomething(testData())).toBeFalse();
    expect(saysSomething(testData({ notes: ['x'] }))).toBeTrue();
    expect(saysSomething(testData({ savedAt: '2026-12-27T10:00:00Z' }))).toBeTrue();
  });

  it('says for how long all of it stops, as far as it is known', () => {
    expect(stopsToSave(testData())).toContain('For how long?');
    expect(stopsToSave(testData({ saveMinutes: 1 }))).toBe('For about 1 minute, as last measured.');
    const savedAt = '2026-12-27T10:00:00Z';
    expect(goesBack(testData({ savedAt, restoreMinutes: 12 }))).toContain(
      'All of it stops meanwhile, for about 12 minutes.',
    );
  });

  it('says what a restore does not bring back', () => {
    const line = 'What "cache" has is in memory only.';
    const said = goesBack(testData({ savedAt: '2026-12-27T10:00:00Z', notKept: [line] }));
    expect(said).toMatch(/^What was written since .* is lost\./);
    expect(said).toContain(line);
  });

  it('shows a state of a newer Flui by its name', () => {
    const step = { ...STEP_OF_LATER, state: 'paused' as never };
    expect(dataSteps(stepsAlone([step]))[0]).toEqual(
      jasmine.objectContaining({ tone: 'neutral', state: 'paused' }),
    );
  });

  it('shows a pull request of a newer Flui by the name of its state', () => {
    expect(pullRequestState({ state: 'later' as never } as never).label).toBe('later');
    expect(workflowState({ workflow: 'later' as never } as never).label).toBe('later');
  });

  it('never reads real data in a state of a newer Flui as none being there', () => {
    const realData = testRealData({ state: 'moving' as never });
    expect(stageText({ ...realData, saved: true })).toMatch(/^What was saved before an update/);
    expect(realDataMark({ realData, state: 'ready' })).not.toBeNull();
  });
});
