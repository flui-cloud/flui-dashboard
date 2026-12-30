import { SetStackComponentsDto } from '../../../core/api/model/setStackComponentsDto';
import { SharedDependencyOnCopy } from '../../../core/api/model/sharedDependencyOnCopy';
import { StackSharedDependencyRequestDto } from '../../../core/api/model/stackSharedDependencyRequestDto';
import { StackLinkDto } from '../../../core/api/model/stackLinkDto';
import { StackSuggestionDto } from '../../../core/api/model/stackSuggestionDto';
import { StackSuggestionsResponseDto } from '../../../core/api/model/stackSuggestionsResponseDto';
import { AppGroupView } from '../../model/application.models';
import { accessOf } from '../../model/app-access';
import { primaryComponentOf } from '../../model/workload-list';
import type { StackDetail } from './stacks.service';

export const COMPONENT_NAME_MAX = 40;
export const COMPONENT_NAME_RULE =
  'Use lowercase letters, numbers and dashes, starting and ending with a letter or number.';

const COMPONENT_NAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const PLAIN_ADDRESS =
  /^([a-z][a-z0-9+.-]{0,30}:\/\/)?[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:\d{1,5})?(\/[\w./~-]*)?$/i;

/** An application, or a whole catalog install, that can be put in a stack. */
export interface Candidate {
  /** Any application of it: the API takes the whole install with it. */
  applicationId: string;
  applicationIds: readonly string[];
  title: string;
  detail: string;
  projectId: string;
  clusterId: string;
}

/** What a person can add, from the list or from a proposal. */
export type Choice = Pick<Candidate, 'applicationId' | 'applicationIds' | 'title' | 'detail'> & {
  readonly reasons?: readonly string[];
};

export interface DraftComponent {
  applicationId: string;
  applicationIds: readonly string[];
  title: string;
  detail: string;
  name: string;
  /** Why it was proposed; empty when a person chose it or it was already there. */
  reasons: readonly string[];
}

export interface DraftDependency {
  name: string;
  title: string;
  applicationId?: string;
  address?: string;
  onCopy?: SharedDependencyOnCopy;
  /** Declared, and not the caller's to see: the API keeps it whatever is sent. */
  hidden: boolean;
  /** A stand-in for the real address: sent back, it would take its place. */
  masked: boolean;
  /** What it named was deleted: it can only be taken off the list. */
  gone: boolean;
}

export interface Proposal {
  applicationId: string;
  applicationIds: readonly string[];
  title: string;
  detail: string;
  reasons: string[];
  inAnotherStack: boolean;
  /** The API refuses a stack with an application the caller may only read. */
  readOnly: boolean;
}

export function componentNameFor(text: string): string {
  const name = text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, COMPONENT_NAME_MAX)
    .replace(/^-|-$/g, '');
  return name || 'component';
}

export function freeName(text: string, taken: readonly string[]): string {
  const name = componentNameFor(text);
  if (!taken.includes(name)) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name.slice(0, COMPONENT_NAME_MAX - 4)}-${n}`;
    if (!taken.includes(candidate)) return candidate;
  }
}

export function sizeText(applications: number, fromCatalog: boolean): string {
  const many = applications > 1 ? `${applications} applications` : '';
  if (!fromCatalog) return many;
  return many ? `From the catalog, ${many}` : 'From the catalog';
}

const detailOf = (group: AppGroupView): string =>
  sizeText(group.components.length, !!(group.catalogInstallId || group.catalogSlug));

const choiceOf = (group: AppGroupView): Choice => ({
  applicationId: (primaryComponentOf(group) ?? group.components[0]).id,
  applicationIds: group.components.map((c) => c.id),
  title: group.name,
  detail: detailOf(group),
});

export function shareableFrom(groups: readonly AppGroupView[]): Choice[] {
  return groups
    .filter((group) => group.category !== 'system' && group.status !== 'deleting')
    .map(choiceOf)
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** What can go in a new component: the caller's own applications, in a project and in no stack. */
export function candidatesFrom(listed: readonly AppGroupView[]): Candidate[] {
  return listed
    .filter(
      (group) =>
        !group.stackId &&
        !!group.projectId &&
        group.category !== 'system' &&
        group.status !== 'deleting' &&
        !isReadOnly(group),
    )
    .map((group) => ({
      ...choiceOf(group),
      projectId: group.projectId!,
      clusterId: group.clusterId,
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

function isReadOnly(group: AppGroupView | undefined): boolean {
  return !!group?.components.some((c) => {
    const access = accessOf(c);
    return access?.readOnly || access?.showcase;
  });
}

export function draftOf(
  source: Choice,
  taken: readonly string[],
  reasons: readonly string[] = [],
): DraftComponent {
  return {
    applicationId: source.applicationId,
    applicationIds: source.applicationIds,
    title: source.title,
    detail: source.detail,
    name: freeName(source.title, taken),
    reasons,
  };
}

export function componentsOf(
  stack: StackDetail,
  groups: readonly AppGroupView[],
): DraftComponent[] {
  return stack.components
    .filter((component) => component.applications.length > 0)
    .map((component) => {
      const ids = component.applications.map((a) => a.id);
      const group = groups.find((g) => g.components.some((c) => ids.includes(c.id)));
      return {
        applicationId: ids[0],
        applicationIds: ids,
        title:
          group?.name ??
          (component.applications.length === 1 ? component.applications[0].name : component.name),
        detail: sizeText(ids.length, !!component.catalogInstallId),
        name: component.name,
        reasons: [],
      };
    });
}

/** What the API answers with in place of an address while masking is on: names and ranges nobody can own. */
function isMasked(address: string | null): boolean {
  return !!address && /\.mask\.invalid$|^203\.0\.113\.|^2001:db8:/i.test(address);
}

export function dependenciesOf(stack: StackDetail): DraftDependency[] {
  return stack.sharedDependencies.map((d) => ({
    name: d.name,
    title: d.applicationName ?? d.address ?? '',
    ...(d.applicationId ? { applicationId: d.applicationId } : {}),
    ...(!d.applicationId && d.address ? { address: d.address } : {}),
    onCopy: d.onCopy,
    hidden: d.unavailable,
    masked: isMasked(d.address),
    gone: stack.notices.some(
      (n) => n.kind === 'dependency-gone' && n.message.includes(`"${d.name}"`),
    ),
  }));
}

/** Why an application is proposed. Names the variable, and never what it holds. */
export function reasonText(link: StackLinkDto, nameOf: (id: string) => string): string {
  const from = nameOf(link.fromApplicationId);
  const to = nameOf(link.toApplicationId);
  switch (link.source) {
    case 'same-install':
      return `Installed together with ${from}`;
    case 'attached-service':
      return `${to} was attached to ${from}`;
    case 'catalog-dependency':
      return `${from} was installed to use ${to}`;
    default:
      return link.variable
        ? `${from} uses ${to} through the variable ${link.variable}`
        : `${from} uses ${to}`;
  }
}

/** Suggestions come one application at a time; a person picks whole components. */
export function proposalsFrom(
  answers: readonly StackSuggestionsResponseDto[],
  groups: readonly AppGroupView[],
): { components: Proposal[]; shared: Proposal[] } {
  const groupOf = new Map(groups.flatMap((g) => g.components.map((c) => [c.id, g] as const)));
  const names = new Map(groups.flatMap((g) => g.components.map((c) => [c.id, c.name] as const)));
  for (const answer of answers) {
    for (const s of [...answer.components, ...answer.sharedDependencies]) {
      if (!names.has(s.applicationId)) names.set(s.applicationId, s.name);
    }
  }
  const nameOf = (id: string) => names.get(id) ?? 'another application';

  const fold = (suggestions: readonly StackSuggestionDto[], whole: boolean): Proposal[] => {
    const found = new Map<string, Proposal>();
    for (const s of suggestions) {
      const group = whole ? groupOf.get(s.applicationId) : undefined;
      const key = group?.id ?? s.applicationId;
      const reasons = s.reasons.map((r) => reasonText(r, nameOf));
      const known = found.get(key);
      if (known) {
        known.reasons.push(...reasons.filter((r) => !known.reasons.includes(r)));
        continue;
      }
      found.set(key, {
        applicationId: s.applicationId,
        applicationIds: group?.components.map((c) => c.id) ?? [s.applicationId],
        title: group?.name ?? s.name,
        detail: group ? detailOf(group) : '',
        reasons: [...new Set(reasons)],
        inAnotherStack: !!s.stackId,
        readOnly: whole && isReadOnly(group),
      });
    }
    return [...found.values()].sort((a, b) => a.title.localeCompare(b.title));
  };

  return {
    components: fold(
      answers.flatMap((a) => a.components),
      true,
    ),
    shared: fold(
      answers.flatMap((a) => a.sharedDependencies),
      false,
    ),
  };
}

export function nameProblem(name: string, all: readonly string[]): string | null {
  if (!name) return 'Give it a name.';
  if (name.length > COMPONENT_NAME_MAX) return `Use at most ${COMPONENT_NAME_MAX} characters.`;
  if (!COMPONENT_NAME.test(name)) return COMPONENT_NAME_RULE;
  if (all.filter((n) => n === name).length > 1) return 'This name is used twice in the stack.';
  return null;
}

export function addressProblem(address: string): string | null {
  if (!address) return 'Give a host or a URL.';
  return PLAIN_ADDRESS.test(address) && address.length <= 500
    ? null
    : 'Give a host or a URL without a user, a password, a query or a fragment.';
}

function dependencyRequest(d: DraftDependency): StackSharedDependencyRequestDto {
  return {
    name: d.name,
    ...(d.applicationId ? { applicationId: d.applicationId } : { address: d.address }),
    ...(d.onCopy ? { onCopy: d.onCopy } : {}),
  };
}

/** What is sent. The shared dependencies travel only when they changed: left out, the API keeps its list. */
export function requestOf(
  components: readonly DraftComponent[],
  dependencies: readonly DraftDependency[],
  before: readonly DraftDependency[] | null,
): SetStackComponentsDto {
  const masked = before?.some((d) => d.masked);
  const changed = before
    ? !masked && JSON.stringify(dependencies) !== JSON.stringify(before)
    : dependencies.length > 0;
  return {
    components: components.map((c) => ({ applicationId: c.applicationId, name: c.name })),
    ...(changed
      ? { sharedDependencies: dependencies.filter((d) => !d.hidden).map(dependencyRequest) }
      : {}),
  };
}
