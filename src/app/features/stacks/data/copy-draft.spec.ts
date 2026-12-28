import { Ask, answersOf, askKey, asksOf, isHalfSaid, mergeAsks, versionsOf } from './copy-draft';

describe('what is said of a copy', () => {
  it('sends only the components with another version, a pull request without its sign', () => {
    expect(
      versionsOf({
        web: { from: 'pull_request', ref: ' #42 ' },
        api: { from: 'current', ref: '' },
        db: { from: 'branch', ref: ' ' },
      }),
    ).toEqual([{ component: 'web', from: 'pull_request', ref: '42' }]);
  });

  it('knows a version that is chosen and not named yet', () => {
    expect(isHalfSaid({ web: { from: 'branch', ref: '' } })).toBeTrue();
    expect(isHalfSaid({ web: { from: 'current', ref: '' } })).toBeFalse();
  });

  const asks = asksOf({
    needed: [{ component: 'api', variable: 'STRIPE_KEY', reason: 'A secret.' }],
    toConfirm: [
      { component: 'api', field: 'env.LEGACY', variable: 'LEGACY', required: true },
      { component: 'web', field: 'gateway', variable: null, required: false },
    ],
  });

  it('asks first what points outside, and only a variable can get a value', () => {
    expect(asks.map((a) => [a.name, a.kind, a.takesValue])).toEqual([
      ['LEGACY', 'outside', true],
      ['gateway', 'outside', false],
      ['STRIPE_KEY', 'needed', true],
    ]);
  });

  it('sends the answers that are complete', () => {
    const [legacy, gateway, stripe] = asks;
    expect(
      answersOf(asks, {
        [askKey(legacy)]: { use: 'source', value: '' },
        [askKey(gateway)]: { use: '', value: '' },
        [askKey(stripe)]: { use: 'value', value: '' },
      }),
    ).toEqual([{ component: 'api', name: 'LEGACY', use: 'source' }]);
    expect(answersOf(asks, { [askKey(stripe)]: { use: 'value', value: 'k' } })).toEqual([
      { component: 'api', name: 'STRIPE_KEY', use: 'value', value: 'k' },
    ]);
  });

  it('keeps a question on screen once its answer took it out of the plan', () => {
    const [legacy, gateway, stripe] = asks;
    const given = { [askKey(legacy)]: { use: 'source' as const, value: '' } };
    const names = (list: Ask[]) => list.map((a) => a.name);
    expect(names(mergeAsks(asks, [stripe, gateway], given))).toEqual([
      'LEGACY',
      'gateway',
      'STRIPE_KEY',
    ]);
    expect(names(mergeAsks(asks, [stripe], {}))).toEqual(['STRIPE_KEY']);
  });
});
