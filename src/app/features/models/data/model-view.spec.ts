import { access, cluster, mistral, ollama, other } from '../testing/models-fixture';
import {
  amount,
  asked,
  choicesOf,
  fullName,
  goesTo,
  leavesFor,
  monthAside,
  requestsText,
  stateOf,
  usedBy,
  usedPercent,
} from './model-view';

const sources = [ollama, mistral, other];

describe('what the dashboard says of models', () => {
  it('says where a question goes before anything else', () => {
    expect(sources.map(goesTo)).toEqual([
      'Stays on this cluster',
      'Sent to France',
      'Country not declared',
    ]);
    expect(asked(other).tone).toBe('warning');
  });

  it('names a model by where it answers from', () => {
    expect(fullName('mistral/large', sources)).toBe('Mistral / large');
    expect(fullName('gone/large', sources)).toBe('gone/large');
  });

  it('warns once for all the places questions are sent to', () => {
    expect(leavesFor(['ollama/qwen3:4b'], sources)).toBeNull();
    expect(leavesFor(['mistral/large', 'mistral/small'], sources)).toBe(
      'What it asks is sent to France',
    );
    expect(leavesFor(['other-account/large', 'mistral/large'], sources)).toBe(
      'What it asks is sent to France and a country nobody declared',
    );
  });

  it('keeps in the list a model it was given that nothing answers for', () => {
    const [first, ...rest] = choicesOf(sources, ['gone/large', 'mistral/large']);
    expect(first).toEqual(jasmine.objectContaining({ id: 'gone/large', name: 'gone/large' }));
    expect(rest.length).toBe(4);
  });

  it('says the state by what matters most', () => {
    expect(stateOf(access()).label).toBe('Ready');
    expect(stateOf(access({ usedThisMonth: 5_000_000 })).label).toBe('At its limit');
    expect(stateOf(access({ reason: 'Nothing answers for a/b any more.' })).tone).toBe('warning');
    expect(stateOf(access({ state: 'waiting' })).tone).toBe('progress');
    expect(
      stateOf(access({ state: 'waiting', reason: 'It did not take the change yet.' })),
    ).toEqual({
      tone: 'warning',
      label: 'Trying again',
    });
    expect(stateOf(access({ state: 'waiting' }), 'failed').label).toBe('Not working');
  });

  it('counts the applications of a source', () => {
    expect(sources.map((source) => usedBy(source, cluster()))).toEqual([0, 1, 0]);
  });

  it('says the month up to its last day', () => {
    expect(monthAside(access())).toBe('of 5,000,000 tokens, until 31 January');
    expect(monthAside(access({ tokensPerMonth: null, monthEndsAt: null }))).toBe('tokens');
    expect(usedPercent(access())).toBe(25);
    expect(usedPercent(access({ tokensPerMonth: null }))).toBeNull();
  });

  it('adds up what was asked of every model', () => {
    const use = { model: 'a', requests: 1, failed: 0, promptTokens: 1, completionTokens: 1 };
    expect(requestsText([])).toBe('Nothing asked yet');
    expect(requestsText([use])).toBe('1 request');
    expect(requestsText([use, { ...use, requests: 1199, failed: 3 }])).toBe(
      '1,200 requests, 3 not answered',
    );
  });

  it('reads an amount however its thousands are written, and nothing else', () => {
    expect(
      ['5000000', '5,000,000', '5.000.000', ' 5 000 000 '].map((t) => amount(t, 1000)),
    ).toEqual([5_000_000, 5_000_000, 5_000_000, 5_000_000]);
    expect(amount('', 1000)).toBeNull();
    expect(['1.5', '-2000', 'many', '999'].map((t) => amount(t, 1000))).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});
