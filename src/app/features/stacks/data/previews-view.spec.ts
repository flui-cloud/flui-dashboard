import { HttpErrorResponse } from '@angular/common/http';
import { OFF, testPreviews, testPullRequest, testSaved } from '../testing/previews-fixture';
import { changedSince, draftOf, requestOf, sameSettings } from './previews-draft';
import {
  askAgain,
  isUntouched,
  needsAHand,
  previewErrorText,
  previewRules,
  pullRequestUrl,
  repositoriesOf,
} from './previews-view';

const refused = (status: number, message: string) =>
  new HttpErrorResponse({ status, error: { message } });

describe('what is asked of the previews', () => {
  it('says every switch, since one left out is off', () => {
    expect(requestOf(draftOf(OFF))).toEqual({
      create: false,
      update: false,
      remove: false,
      recreate: false,
      comment: false,
      removeAfterHours: null,
      onForcePush: 'keep',
    });
  });

  it('keeps the duration and the cluster that are set', () => {
    const request = requestOf(draftOf(testPreviews({ hours: 24, clusterId: 'c2' })));
    expect(request).toEqual(jasmine.objectContaining({ hours: 24, clusterId: 'c2' }));
    expect('delivery' in request).toBeFalse();
  });

  it('keeps the last backup while a switch is on, and says nothing of it once all are off', () => {
    expect(requestOf(draftOf(testPreviews({ lastBackup: true }))).lastBackup).toBeTrue();
    expect('lastBackup' in requestOf(draftOf({ ...OFF, lastBackup: true }))).toBeFalse();
  });

  it('names the components whose repository changes, and how the change gets there', () => {
    const draft = {
      ...draftOf(OFF),
      workflows: { api: 'setUp', web: 'takeAway' } as const,
      delivery: 'pull-request' as const,
    };
    expect(requestOf(draft)).toEqual(
      jasmine.objectContaining({ setUp: ['api'], takeAway: ['web'], delivery: 'pull-request' }),
    );
  });

  it('sees that somebody else saved them, by what they say or by whose name is on them', () => {
    const read = testPreviews();
    expect(changedSince(read, testPreviews({ pullRequests: [testPullRequest()] }))).toBeFalse();
    expect(changedSince(read, testPreviews({ hours: 4 }))).toBeTrue();
    expect(changedSince(read, testPreviews({ actsAs: 'other' }))).toBeTrue();
    expect(sameSettings(read, OFF)).toBeFalse();
  });
});

describe('the previews in words', () => {
  it('is untouched only while there is nothing to show', () => {
    expect(isUntouched(OFF, false)).toBeTrue();
    expect(isUntouched({ ...OFF, pullRequests: [testPullRequest()] }, false)).toBeFalse();
    expect(isUntouched(testPreviews(), false)).toBeFalse();
  });

  it('counts each repository once, and only those set up', () => {
    const [api, db] = testPreviews().components;
    expect(repositoriesOf(testPreviews({ components: [api, { ...api }, db] }))).toEqual([
      'acme/api',
    ]);
    expect(repositoriesOf(OFF)).toEqual([]);
  });

  it('offers to ask again for one that stopped or has nothing', () => {
    expect(askAgain(testPullRequest({ state: 'stopped' }))).toBe('Try again');
    expect(askAgain(testPullRequest({ instanceId: null }))).toBe('Preview');
    expect(askAgain(testPullRequest())).toBeNull();
    expect(askAgain(testPullRequest({ state: 'building', instanceId: null }))).toBeNull();
  });

  it('says what is done, a line each, and marks what loses data', () => {
    const what = (over: Parameters<typeof testPreviews>[0]) =>
      previewRules(testPreviews(over), () => 'second').map(
        (r) => `${r.when}: ${r.what}${r.loses ? '!' : ''}`,
      );
    expect(
      what({ hours: 48, clusterId: 'c2', removeAfterHours: 24, onForcePush: 'recreate' }),
    ).toEqual([
      'Opened: New instance',
      'New commit: Updated',
      'History rewritten: Its data is lost!',
      'Closed: Removed after 1 day, with its data!',
      'Lasts: 2 days, then removed',
      'Runs on: second',
    ]);
    const backed = what({ lastBackup: true });
    expect(backed).toContain('Closed: Removed');
    expect(backed).toContain('Before removal: Database backup where possible, kept 30 days');
    expect(previewRules(OFF, () => undefined).map((r) => r.what)).toEqual([
      'As other instances',
      'Cluster of the stack',
    ]);
  });

  it('links to the pull request on GitHub', () => {
    expect(pullRequestUrl(testPullRequest())).toBe('https://github.com/acme/api/pull/12');
  });

  it('stays on screen only when something is left to do or to know', () => {
    const done = { component: 'api', pullRequestUrl: null, left: [] };
    expect(needsAHand(testSaved({ changed: [done] }))).toBeFalse();
    expect(needsAHand(testSaved({ changed: [{ ...done, left: ['a secret'] }] }))).toBeTrue();
    expect(needsAHand(testSaved({ notes: ['x'] }))).toBeTrue();
  });

  it('passes on what the API says of a pull request, and explains an older one', () => {
    expect(previewErrorText(refused(404, 'acme/api has no pull request #9.'), 'ask')).toBe(
      'acme/api has no pull request #9.',
    );
    expect(previewErrorText(refused(404, 'Cannot GET /x'), 'read')).toContain('Update it');
    expect(previewErrorText(refused(403, 'Not allowed: app:create'), 'ask')).toBe(
      'You may not create temporary instances here.',
    );
    expect(previewErrorText(refused(409, 'It comes from a fork.'), 'ask')).toBe(
      'It comes from a fork.',
    );
  });
});
