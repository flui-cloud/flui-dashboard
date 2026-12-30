import type { CopyNoteDto } from '../../../core/api/model/copyNoteDto';
import type { StopOriginalDto } from '../../../core/api/model/stopOriginalDto';
import type { ClonePlan, InstancePlan } from './copies.service';
import type { CopyPlan } from './copy-draft';
import { mayReachOriginal } from './copy-plan-view';
import { openToAnybody } from './instance-network';
import { NoteInView, NoteLines, NotesShown, Told, joined, saysOf, shownOf } from './notes';
import type { RealDataPlan } from './real-data';
import { toSay } from './real-data-draft';

type Code = CopyNoteDto['code'];
type Lines = Partial<Record<Code, (count: number) => string>>;

/** They explain, or the page says them where they belong: on a row, as a choice, or in what somebody agrees to. */
const CLOSED: readonly Code[] = [
  'address_to_fill',
  'anonymizing_declared',
  'asks_sign_in',
  'broker_setup',
  'certificate_limits',
  'cut_off',
  'data_replaced',
  'data_unreadable',
  'exists_already',
  'fixed_size',
  'from_backup',
  'image_servers_unknown',
  'init_steps_run',
  'jobs_off',
  'kept_apart_until_ready',
  'left_out',
  'links_to_original',
  'messages_not_copied',
  'name_code',
  'needs_room',
  'network_closed',
  'no_public_address',
  'not_anonymized',
  'older_tables',
  'original_stopped',
  'original_untouched',
  'own_sign_in_off',
  'preview_values_left_out',
  'pull_request_code',
  'read_is_logged',
  'releases_off',
  'same_access_rules',
  'single_database',
  'size_unknown',
  'starts_again',
  'starts_empty',
  'starts_inside',
  'unchecked_backup',
  'values_of_original',
  'way_out',
  'what_is_copied',
  'written_from_outside',
];

/** The gravest first: what is lost, who can read or get in, what acts outside, what stops or slows, what costs. */
const DATA_LINES: Lines = {
  empty_backup: () => 'A backup it would come from is empty',
  data_may_be_unreadable: () => 'Some data may be unreadable in the copy',
  oldest_backup_may_go: () => 'The oldest backup of the original may go',
  signs_in_to_original: () =>
    'Set its own address before anybody uses it, or they sign in to the original',
  accounts_of_original: () => 'People sign in with the accounts of the original',
  keys_of_original: () => 'Whoever reads the copy can read what a key of the original protects',
  secrets_in_copy: () => 'Passwords and keys of the original may be in the copy',
  passwords_may_remain: () => 'Its files may hold passwords of the original',
  shares_with_original: () => 'Once it runs, it uses what the stack shares with the original',
  databases_reachable: () => 'Others on its server may reach its databases meanwhile',
  acts_outside: () => 'It can send email and take payments with this data',
  work_done_again: () => 'It may repeat work that waits in the data',
  way_out_despite_rule: () => 'Copying uses a way out that this cluster closes',
  original_slowed: () => 'The original may slow down or not answer meanwhile',
  not_one_moment: () => 'What is copied is not all of one moment',
  may_add_server: () => 'A server may be added, and is paid for',
};

const DATA_TO_DO: Lines = {
  files_may_lead_back: () =>
    'It is refused if its files hold an address or password of the original',
  copy_may_stop: () => 'It may stop halfway and keep nothing: ask for it again then',
  secret_is_a_word: () => 'Files with a common word marked as secret are not kept: check them',
  steps_skipped: (count) =>
    count === 1 ? '1 step of flui.yaml will not run' : `${count} steps of flui.yaml will not run`,
  pipelines_without_model: () => 'Some pipelines need a model of their own in the copy',
};

const PLAN_TO_DO: Lines = {
  init_steps_not_run: () => 'Steps under init of flui.yaml do not run in it',
  no_backups: () => 'It has no backups until you set them up',
  image_must_be_public: () => 'Make sure that its image is public',
  image_by_name: () => 'Check its version: an image is known only by its name',
};

export const LONGEST = 'Starting again can take up to an hour, or until Flui is back';

const STOP_LINES: Lines = {
  may_last_longer: () => LONGEST,
  place_not_kept: () => 'If something takes its place on the servers, it waits for room',
  jobs_skipped: () => 'Scheduled jobs due meanwhile are skipped',
};

const known = (lines: Lines): NoteLines => lines as NoteLines;

/** Leaves the line of a code out, and keeps its words for who asks. */
function without(lines: Lines, said: readonly Code[]): { inView: NoteLines; closed: Code[] } {
  const inView = Object.fromEntries(
    Object.entries(lines).filter(([code]) => !said.includes(code as Code)),
  ) as Lines;
  return { inView: known(inView), closed: [...CLOSED, ...said] };
}

type Planned = CopyPlan &
  Partial<
    Pick<InstancePlan, 'signIn' | 'usedByAnybody' | 'network'> &
      Pick<ClonePlan, 'reachesOriginal'> & { kind: string; realData: RealDataPlan }
  > &
  Told;

/** Data of the original is in it, and it is temporary: then it reaches nothing of what the stack shares. */
export const isCutOff = ({ kind, realData }: Pick<Planned, 'kind' | 'realData'>): boolean =>
  kind !== 'clone' && !!realData;

/** What the fields of an answer tell is in view also with an API that gives its notes no code. */
function withFacts(shown: NotesShown, facts: Lines, told: Told): NotesShown {
  const missing = Object.entries(facts)
    .filter(([code]) => !shown.inView.some((note) => note.code === code))
    .map(([code, line]): NoteInView => ({ code, title: line(1), says: saysOf(told, code) }));
  return { ...shown, inView: [...missing, ...shown.inView] };
}

const REACH_EACH_OTHER = 'The copy and the original can reach each other';

/** One from before it was told leaves it out: then it may be so. */
const reachFact = (told: boolean | null | undefined): Lines =>
  mayReachOriginal(told)
    ? {
        can_reach_original: () =>
          told ? REACH_EACH_OTHER : 'The copy and the original may reach each other',
      }
    : {};

/** Of the copy itself. */
export function copyNotes(plan: Planned): NotesShown {
  const open = openToAnybody(plan);
  const outside = plan.creates.filter((c) => c.opensToInternet).map((c) => c.name);
  const facts: Lines = {
    ...(open ? { used_by_anybody: () => open } : {}),
    ...(outside.length
      ? { public_address: () => `Will be open to the internet: ${outside.join(', ')}` }
      : {}),
    ...(plan.kind === 'clone' ? reachFact(plan.reachesOriginal) : {}),
  };
  const lines: Lines = {
    used_by_anybody: () => 'Anybody who opens it uses what the stack shares',
    public_address: () => 'Will be open to the internet',
    can_reach_original: () => REACH_EACH_OTHER,
    used_by_who_signs_in: () => 'Whoever opens it uses what the stack shares',
    keys_of_original: () => 'It gets keys of the original',
    ...facts,
  };
  /** Where its network is chosen, it says that a key of the original keeps it closed. */
  const said: Code[] = [
    'shares_with_original',
    ...(plan.network?.closedBecause === 'key' && !plan.realData
      ? (['keys_of_original'] as const)
      : []),
    ...(isCutOff(plan) ? (['used_by_who_signs_in'] as const) : []),
  ];
  const { no_backups, ...expected } = PLAN_TO_DO;
  const isTemporary = plan.kind !== 'clone';
  const shown = shownOf(plan, {
    ...without(lines, [...said, ...(isTemporary ? (['no_backups'] as const) : [])]),
    toDo: known(isTemporary ? expected : { no_backups, ...expected }),
  });
  return withFacts(shown, facts, plan);
}

/** Where the data goes, for what no note says there. */
export interface DataPlace {
  /** A stack of its own once it runs. */
  readonly permanent: boolean;
  /** Whether the copy and the original can reach each other. False also where the page says it already. */
  readonly reachesOriginal: boolean | null | undefined;
  readonly stops: boolean;
  /** The copy is there already, and nothing else on the page says what it shares. */
  readonly there: boolean;
}

/** One that names something else too, or nothing, is not of these alone. */
function isOnlyOf(message: string, { choices, startsEmpty }: RealDataPlan, these: string[]) {
  const all = [...choices.map((c) => c.component), ...startsEmpty];
  const named = all.filter((name) => message.includes(`"${name}"`));
  return named.length > 0 && named.every((name) => these.includes(name));
}

/** Of the data of the original. What somebody has to agree to, or chose for a key, is not said twice. */
export function dataNotes(
  plan: RealDataPlan,
  { permanent, reachesOriginal, stops, there }: DataPlace,
): NotesShown {
  const agreed = (kind: string): string[] =>
    toSay(plan, stops).flatMap((one) => (one.kind === kind ? [one.of] : []));
  const live = plan.choices.filter((c) => c.use === 'copy' && c.from !== 'backup');
  /** With the original stopped, what is read of it as it is now is of one moment. */
  const ofOneMoment = stops ? live.map((c) => c.component) : agreed('approximate');
  const saidOf: Partial<Record<Code, (message: string) => boolean>> = {
    secrets_in_copy: (message) => isOnlyOf(message, plan, agreed('secrets')),
    work_done_again: (message) => isOnlyOf(message, plan, agreed('messages')),
    not_one_moment: (message) => isOnlyOf(message, plan, ofOneMoment),
    keys_of_original: (message) =>
      plan.dataKeys.some(
        ({ component, name, use }) =>
          use === 'original' &&
          message.includes(`"${component}"`) &&
          message.split(/\W+/).includes(name),
      ),
  };
  const isSaid = ({ code, message }: CopyNoteDto): boolean => !!saidOf[code]?.(message);
  const rest = plan.noted?.filter((note) => !isSaid(note));
  const rules = without(DATA_LINES, there ? [] : ['shares_with_original']);
  const { closed, ...others } = shownOf(
    { notes: plan.notes, noted: rest },
    { ...rules, toDo: known(DATA_TO_DO) },
  );
  const said = plan.noted?.filter(isSaid).map(({ message }) => message) ?? [];
  const shown = { ...others, closed: [...said, ...closed] };
  const facts: Lines = {
    ...reachFact(reachesOriginal),
    ...(permanent ? { acts_outside: DATA_LINES.acts_outside } : {}),
  };
  return joined(
    withFacts(shown, facts, plan),
    ['work_done_again', 'acts_outside'],
    'It can send email, take payments and repeat work that waits',
  );
}

/** A copy that holds nothing yet loses nothing. An older API does not tell which. */
export const losesItsData = (plan: RealDataPlan): boolean =>
  !plan.noted || saysOf(plan, 'data_replaced').length > 0;

export const stopNotes = (stop: StopOriginalDto): NotesShown =>
  shownOf(stop, { inView: known(STOP_LINES), closed: CLOSED });
