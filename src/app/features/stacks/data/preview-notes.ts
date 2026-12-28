import { NoteRules, NotesShown, Told, joined, shownOf } from './notes';
import type { PreviewNote } from './previews.service';

type Code = PreviewNote['code'];

const OPEN = 'Anybody with its address can open an instance, without signing in';
const OPEN_FROM_COMMENTS =
  'Anybody who reads the comments can open the instances, without signing in';

const IN_VIEW: Partial<Record<Code, (count: number) => string>> = {
  not_checked: () => 'Not checked: which values can be read, and what is missing',
  open_to_anybody: () => OPEN,
  uses_original: () => 'Whoever opens an instance uses applications of the original',
  comments_open: () => OPEN_FROM_COMMENTS,
  closed_unknown: () => 'Some instances may go away now',
  removes_now: () => 'Some instances go away now',
  no_last_backup: () => 'No last backup can be made now: instances due to go wait for you',
  left_behind: (count) =>
    count === 1
      ? '1 instance no longer follows its pull request'
      : `${count} instances no longer follow their pull requests`,
};

const CLOSED: readonly Code[] = [
  'last_backups',
  'code_runs',
  'comments_readable',
  'build_minutes',
  'forks_allowed',
  'forks_not_built',
  'in_your_name',
  'history_data_lost',
];

const RULES: Record<'plan' | 'saved', NoteRules> = {
  plan: {
    inView: IN_VIEW,
    closed: CLOSED,
    shown: ['removes_now', 'closed_unknown', 'values_readable', 'addresses_left_out'] as Code[],
  },
  saved: {
    inView: IN_VIEW,
    closed: [...CLOSED, 'values_readable', 'addresses_left_out'] as Code[],
  },
};

/** That the instances are open and that the comments give their addresses is one thing to know. */
export const previewNotes = (told: Told, where: 'plan' | 'saved'): NotesShown =>
  joined(shownOf(told, RULES[where]), ['open_to_anybody', 'comments_open'], OPEN_FROM_COMMENTS);
