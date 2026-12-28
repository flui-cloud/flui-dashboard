import { PreviewNoteCode } from '../../../core/api/model/previewNoteCode';
import { previewNotes } from './preview-notes';

const noted = (...codes: string[]) =>
  codes.map((code, at) => ({ code: code as PreviewNoteCode, message: `${code} ${at}` }));
const seen = (codes: string[], where: 'plan' | 'saved' = 'plan') =>
  previewNotes({ noted: noted(...codes) }, where).inView.map(({ code }) => code);
const closed = (codes: string[], where: 'plan' | 'saved' = 'plan') =>
  previewNotes({ noted: noted(...codes) }, where).closed;

describe('previewNotes', () => {
  it('has in view what has to be known now', () => {
    for (const code of [
      'no_last_backup',
      'left_behind',
      'not_checked',
      'uses_original',
      'open_to_anybody',
      'comments_open',
    ]) {
      expect(seen([code])).toEqual([code]);
      expect(closed([code])).toEqual([]);
    }
  });

  it('loses none of them: in view, closed, or shown by the plan itself', () => {
    const elsewhere = ['removes_now', 'closed_unknown', 'values_readable', 'addresses_left_out'];
    for (const code of Object.values(PreviewNoteCode)) {
      const [plan, saved] = (['plan', 'saved'] as const).map(
        (where) => seen([code], where).length + closed([code], where).length,
      );
      expect(plan)
        .withContext(code)
        .toBe(elsewhere.includes(code) ? 0 : 1);
      expect(saved).withContext(code).toBe(1);
    }
  });

  it('keeps closed what only explains', () => {
    for (const code of [
      'last_backups',
      'code_runs',
      'comments_readable',
      'forks_allowed',
      'forks_not_built',
      'in_your_name',
      'build_minutes',
      'history_data_lost',
    ]) {
      expect(closed([code])).toEqual([`${code} 0`]);
    }
  });

  it('says one line for all those left behind, with how many', () => {
    const { inView } = previewNotes({ noted: noted('left_behind', 'left_behind') }, 'plan');
    expect(inView).toHaveSize(1);
    expect(inView[0].title).toBe('2 instances no longer follow their pull requests');
    expect(inView[0].says).toEqual(['left_behind 0', 'left_behind 1']);
  });

  it('says once that anybody can open them', () => {
    const { inView, closed: rest } = previewNotes(
      { noted: noted('comments_open', 'open_to_anybody') },
      'plan',
    );
    expect(inView).toEqual([
      {
        code: 'comments_open',
        title: 'Anybody who reads the comments can open the instances, without signing in',
        says: ['open_to_anybody 1', 'comments_open 0'],
      },
    ]);
    expect(rest).toEqual([]);
  });

  it('says after saving what goes away, which nothing else on that page does', () => {
    expect(seen(['removes_now'], 'saved')).toEqual(['removes_now']);
    expect(seen(['closed_unknown'], 'saved')).toEqual(['closed_unknown']);
  });

  it('has in view what it does not know, and says what comes with no code is to be read', () => {
    expect(seen(['brand_new', 'toString'])).toEqual(['brand_new', 'toString']);
    expect(previewNotes({ notes: ['One.', 'Two.'] }, 'plan')).toEqual({
      inView: [],
      toDo: [],
      closed: [],
      unread: ['One.', 'Two.'],
    });
    expect(previewNotes({}, 'saved').unread).toEqual([]);
  });
});
