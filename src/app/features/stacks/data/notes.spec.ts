import { joined, parted, saysOf, shownOf } from './notes';

const RULES = {
  inView: { lost: (count: number) => `${count} lost`, open: () => 'Open' },
  toDo: { check: () => 'Check it' },
  closed: ['calm'],
  shown: ['on_a_row'],
};
const noted = (...codes: string[]) => codes.map((code) => ({ code, message: `About ${code}.` }));

describe('the notes of the API', () => {
  it('are in view, to do or closed by what they are about, in the order of our lines', () => {
    const shown = shownOf(
      { noted: noted('check', 'calm', 'open', 'lost', 'on_a_row', 'lost') },
      RULES,
    );
    expect(shown.inView).toEqual([
      { code: 'lost', title: '2 lost', says: ['About lost.', 'About lost.'] },
      { code: 'open', title: 'Open', says: ['About open.'] },
    ]);
    expect(shown.toDo.map(({ title }) => title)).toEqual(['Check it']);
    expect(shown.closed).toEqual(['About calm.']);
  });

  it('are in view by their first sentence when nobody knows here what they are about', () => {
    const { inView } = shownOf(
      { noted: [{ code: 'new', message: 'It may go. Look at 1.5 of it first.' }] },
      RULES,
    );
    expect(inView).toEqual([
      { code: 'new', title: 'It may go.', says: ['Look at 1.5 of it first.'] },
    ]);
  });

  it('are to be read, all of them, when they come with no code', () => {
    const shown = shownOf({ notes: ['One.', 'Two.'] }, RULES);
    expect(shown).toEqual({ inView: [], toDo: [], closed: [], unread: ['One.', 'Two.'] });
    expect(saysOf({ notes: ['One.'] }, 'lost')).toEqual([]);
  });

  it('are parted after the first sentence', () => {
    expect(parted('It takes 1.5 GB. Free some.')).toEqual({
      first: 'It takes 1.5 GB.',
      rest: 'Free some.',
    });
    expect(parted('No full stop')).toEqual({ first: 'No full stop', rest: '' });
  });

  it('become one where two are one thing, and stay as they are with only one of them', () => {
    const shown = shownOf({ noted: noted('open', 'lost') }, RULES);
    expect(joined(shown, ['open', 'lost'], 'Both').inView).toEqual([
      { code: 'lost', title: 'Both', says: ['About lost.', 'About open.'] },
    ]);
    expect(joined(shown, ['open', 'other'], 'Both')).toBe(shown);
  });
});
