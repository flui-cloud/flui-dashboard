import {
  AgentProposal,
  RequestValue,
  SentenceParts,
  capital,
  sentenceParts,
} from '../../model/agent-cycle.models';

export interface RequestLine {
  readonly says: string;
  /** Something is lost, opened or spent: it is never folded. */
  readonly risk: boolean;
}

/** What was chosen for one component, where the answer is about each of them. */
export interface RequestChoice {
  readonly of: string;
  readonly says: string;
}

export interface RequestPlace {
  readonly to: string;
  /** Where the original is, when it is known to be elsewhere. */
  readonly from: string | null;
  readonly away: boolean;
  /** One of its lines says it already. */
  readonly told: boolean;
}

/** What a person sees of a request before answering it. */
export interface RequestInView extends SentenceParts {
  readonly place: RequestPlace | null;
  readonly choices: readonly RequestChoice[];
  readonly lines: readonly RequestLine[];
  /** The words of the API, for whoever wants all of them. */
  readonly more: string | null;
}

type Asked = Pick<AgentProposal, 'sentence'> & Partial<AgentProposal>;

const LEFT_OUT = new Set(['databases', 'dataKeys', 'more']);
const UNNAMED = /\.item \d+$/;
const CUT = /… \(\d+ more characters\)$/;
const UNKNOWN = 'no choice Flui knows';

export const isChoice = ({ choice }: RequestValue): boolean => choice === true;

/** A list that is not all of what is agreed to stands in for nothing. */
const isWhole = (values: readonly RequestValue[]): boolean =>
  values.some(isChoice) &&
  !values.some(({ name }) => LEFT_OUT.has(name)) &&
  values
    .filter(isChoice)
    .every(
      ({ name, value }) => !UNNAMED.test(name) && !CUT.test(value) && !value.startsWith(UNKNOWN),
    );

const joined = (...parts: (string | undefined)[]): string => parts.filter(Boolean).join(', ');

function placeOf({ destination, target, risks }: Asked): RequestPlace | null {
  const to = joined(destination?.project, destination?.cluster);
  if (!to) return null;
  const away = destination?.sameAsOriginal === false;
  const from = (away && joined(target?.projectName, target?.clusterName)) || null;
  return { to, from, away, told: !!risks?.some(({ code }) => code === 'goes_elsewhere') };
}

const word = (name: string): string => JSON.stringify(name.slice(0, 100));

/** The clause without the place, as Flui writes it. Said in any other way, it stays. */
function withoutPlace(how: string, { destination }: Asked): string | null {
  const { project, cluster } = destination ?? {};
  if (!project || !cluster) return how;
  const said = `n project ${word(project)}, on cluster ${word(cluster)}, not the one of the original`;
  const at = how.indexOf(said) - 1;
  const before = how.slice(0, Math.max(at, 0));
  const after = how.slice(at + 1 + said.length);
  if (at < 0 || (before && !before.endsWith(', ')) || (after && !after.startsWith(', ')))
    return how;
  return capital(joined(before.slice(0, -2), after.slice(2))) || null;
}

/** The one place that decides what is in view. What Flui does not declare as a risk keeps its words whole. */
export function requestInView(asked: Asked): RequestInView {
  const { consequence, parameters = [], risks } = asked;
  const { what, how } = sentenceParts(asked);
  const place = placeOf(asked);
  const words = consequence?.trim() || null;
  const declared = (risks ?? []).map(({ message, level }) => ({
    says: message,
    risk: level !== 'note',
  }));
  const folds = declared.length > 0;
  const listed = folds && !!how && !!place && isWhole(parameters);
  const doubtful = parameters.some((sent) => isChoice(sent) || LEFT_OUT.has(sent.name));
  const said = how && place?.told && !doubtful ? withoutPlace(how, asked) : how;
  return {
    what,
    how: listed ? null : said,
    place,
    choices: parameters.filter(isChoice).map(({ name, value }) => ({
      of: name.split('.').slice(1).join(' ') || name,
      says: value,
    })),
    lines: folds || !words ? declared : [{ says: words, risk: false }],
    more: folds ? [listed && `${how}.`, words].filter(Boolean).join(' ') || null : null,
  };
}

/** Where it goes and what was chosen, as rows, where no other part of the page says it. */
export function rowsOf({ place, choices }: RequestInView): readonly RequestChoice[] {
  if (!place) return choices;
  const { to, from, away, told } = place;
  return [
    ...(told
      ? []
      : [{ of: 'Goes to', says: away && !from ? `${to}, not where the original is` : to }]),
    ...(from ? [{ of: 'From', says: from }] : []),
    ...choices,
  ];
}
