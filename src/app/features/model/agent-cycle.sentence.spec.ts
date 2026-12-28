import { sentenceParts } from './agent-cycle.models';

const NAME = 'Shop — staging';

describe('the sentence of a request, in two parts', () => {
  it('parts it where Flui says, and cuts neither', () => {
    const clause = 'copying "db" from its backup "b1" of 12 Dec 2026, "a — b" empty';
    expect(sentenceParts({ sentence: `copy stack ${NAME} — ${clause}`, clause })).toEqual({
      what: `Copy stack ${NAME}`,
      how: `C${clause.slice(1)}`,
    });
  });

  it('never parts it by itself: a name can hold the same dash', () => {
    for (const clause of [undefined, 'something else']) {
      expect(sentenceParts({ sentence: `restart ${NAME}`, clause })).toEqual({
        what: `Restart ${NAME}`,
        how: null,
      });
    }
  });
});
