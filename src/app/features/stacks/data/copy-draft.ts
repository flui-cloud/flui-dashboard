import { CopyAnswerDto } from '../../../core/api/model/copyAnswerDto';
import { CopyDependencyChoiceDto } from '../../../core/api/model/copyDependencyChoiceDto';
import { CopyVersionRequestDto } from '../../../core/api/model/copyVersionRequestDto';
import { StackInstancePlanDto } from '../../../core/api/model/stackInstancePlanDto';

/** What is said of a copy, temporary or permanent, before it is made. */
export interface CopyChoices {
  clusterId?: string;
  versions?: CopyVersionRequestDto[];
  dependencyChoices?: CopyDependencyChoiceDto[];
  answers?: CopyAnswerDto[];
}

/** What the plans of both kinds of copy have in common. */
export type CopyPlan = Omit<
  StackInstancePlanDto,
  | 'kind'
  | 'expiresAt'
  | 'limits'
  | 'counted'
  | 'existingInstanceId'
  | 'network'
  | 'signIn'
  | 'usedByAnybody'
>;

export type VersionSource = CopyVersionRequestDto.FromEnum | 'current';

export interface VersionChoice {
  readonly from: VersionSource;
  readonly ref: string;
}

export type VersionChoices = Readonly<Record<string, VersionChoice>>;

export const VERSION_SOURCES: readonly {
  readonly from: VersionSource;
  readonly label: string;
  readonly example: string;
}[] = [
  { from: 'current', label: 'What it runs now', example: '' },
  { from: 'branch', label: 'Branch', example: 'feature/checkout' },
  { from: 'commit', label: 'Commit', example: '4f1c2e9' },
  { from: 'pull_request', label: 'Pull request', example: '42' },
  { from: 'tag', label: 'Tag', example: 'v1.4.0' },
  { from: 'artifact', label: 'Image', example: 'sha256:…' },
];

/** The components asked to run something else; one with no version named yet is not among them. */
export function versionsOf(choices: VersionChoices): CopyVersionRequestDto[] {
  return Object.entries(choices).flatMap(([component, { from, ref }]) => {
    const said = from === 'pull_request' ? ref.trim().replace(/^#/, '') : ref.trim();
    return from === 'current' || !said ? [] : [{ component, from, ref: said }];
  });
}

/** True while a kind is chosen and nothing is written next to it. */
export function isHalfSaid(choices: VersionChoices): boolean {
  return Object.values(choices).some((c) => c.from !== 'current' && !c.ref.trim());
}

/** What only a person can say of a variable or an address of the copy. */
export interface Ask {
  readonly kind: 'needed' | 'outside' | 'same';
  readonly component: string;
  /** What the answer is given under: the variable, or where the address is. */
  readonly name: string;
  /** Only what is in a variable can get a value of its own. */
  readonly takesValue: boolean;
  readonly required: boolean;
  readonly reason: string;
}

export interface Answer {
  readonly use: CopyAnswerDto.UseEnum | '';
  readonly value: string;
}

export const askKey = ({ component, name }: Pick<Ask, 'component' | 'name'>): string =>
  JSON.stringify([component, name]);

export function asksOf(plan: Pick<CopyPlan, 'needed' | 'toConfirm'>): Ask[] {
  return [
    ...plan.toConfirm.map((c): Ask => {
      return {
        kind: 'outside',
        component: c.component,
        name: c.variable ?? c.field,
        takesValue: !!c.variable,
        required: c.required,
        reason: c.required
          ? 'It points outside the stack. Say what the copy uses.'
          : 'It points outside the stack. Left out until you say what the copy uses.',
      };
    }),
    ...plan.needed.map((n): Ask => {
      return {
        kind: 'needed',
        component: n.component,
        name: n.variable,
        takesValue: true,
        required: false,
        reason: n.reason,
      };
    }),
  ];
}

export function answersOf(
  asks: readonly Ask[],
  given: Readonly<Record<string, Answer>>,
): CopyAnswerDto[] {
  return asks.flatMap((ask): CopyAnswerDto[] => {
    const answer = given[askKey(ask)];
    const { component, name } = ask;
    if (!answer?.use) return [];
    if (answer.use !== 'value') return [{ component, name, use: answer.use }];
    return answer.value ? [{ component, name, use: 'value', value: answer.value }] : [];
  });
}

/** What is asked now, and what was answered before: an answer takes its line out of the plan. */
export function mergeAsks(
  known: readonly Ask[],
  now: readonly Ask[],
  given: Readonly<Record<string, Answer>>,
): Ask[] {
  const current = new Set(now.map(askKey));
  const answered = known.filter(
    (ask) => !current.has(askKey(ask)) && (ask.kind === 'same' || !!given[askKey(ask)]?.use),
  );
  const order = new Map(known.map((ask, at) => [askKey(ask), at]));
  const at = (ask: Ask) => order.get(askKey(ask)) ?? known.length;
  return [...answered, ...now].sort((a, b) => at(a) - at(b));
}
