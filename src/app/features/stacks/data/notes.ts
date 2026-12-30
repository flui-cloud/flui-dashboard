/** What the API adds in words, with what each is about. An older one gives the words alone. */
export type Told = Readonly<{
  notes?: readonly string[];
  noted?: readonly { readonly code: string; readonly message: string }[];
}>;

/** One of our lines, with what the API says of it behind. */
export interface NoteInView {
  readonly code: string;
  readonly title: string;
  readonly says: readonly string[];
}

export interface NotesShown {
  readonly inView: readonly NoteInView[];
  /** Nothing is at risk, and somebody has to see to it all the same. */
  readonly toDo: readonly NoteInView[];
  /** What only explains. */
  readonly closed: readonly string[];
  /** Nobody can tell here what they are about, so whoever decides is sent to read them. */
  readonly unread: readonly string[];
}

/** How many notes say it, for one that comes several times. */
export type NoteLines = Readonly<Record<string, (count: number) => string>>;

export interface NoteRules {
  /** What has to be seen without opening anything. */
  readonly inView: NoteLines;
  readonly toDo?: NoteLines;
  readonly closed: readonly string[];
  /** What the page already shows, from other fields. */
  readonly shown?: readonly string[];
}

/** Its first sentence, and the rest of it if there is any. */
export function parted(text: string): { readonly first: string; readonly rest: string } {
  const first = /^.+?[.!?](?=\s|$)/s.exec(text)?.[0] ?? text;
  return { first, rest: text.slice(first.length).trim() };
}

/** The one place that decides what of the notes is in view. One of a kind not known here is, by its first sentence. */
export function shownOf({ notes, noted }: Told, rules: NoteRules): NotesShown {
  if (!noted) return { inView: [], toDo: [], closed: [], unread: notes ?? [] };
  const { inView, toDo = {}, closed, shown = [] } = rules;
  const told = noted.filter(({ code }) => !shown.includes(code));
  const linesOf = (lines: NoteLines): NoteInView[] =>
    Object.entries(lines).flatMap(([code, title]) => {
      const says = saysOf({ noted: told }, code);
      return says.length ? [{ code, title: title(says.length), says }] : [];
    });
  const known = new Set([...Object.keys(inView), ...Object.keys(toDo), ...closed]);
  const unknown = told
    .filter(({ code }) => !known.has(code))
    .map(({ code, message }): NoteInView => {
      const { first, rest } = parted(message);
      return { code, title: first, says: rest ? [rest] : [] };
    });
  return {
    inView: [...linesOf(inView), ...unknown],
    toDo: linesOf(toDo),
    closed: told.filter(({ code }) => closed.includes(code)).map(({ message }) => message),
    unread: [],
  };
}

/** What the API says of one thing, for the place that already shows it. */
export const saysOf = ({ noted }: Told, code: string): string[] =>
  (noted ?? []).filter((note) => note.code === code).map(({ message }) => message);

/** Two that are one thing to who reads them: a line with the words of both. */
export function joined(
  shown: NotesShown,
  codes: readonly [string, string],
  title: string,
): NotesShown {
  const both = shown.inView.filter(({ code }) => codes.includes(code));
  if (both.length < 2) return shown;
  const one = { code: codes[1], title, says: both.flatMap(({ says }) => says) };
  return {
    ...shown,
    inView: shown.inView.flatMap((note) => {
      if (note === both[0]) return [one];
      return note === both[1] ? [] : [note];
    }),
  };
}
