import { NeedsYouItem } from '../../features/service/fleet.service';
import { AppGroupView, ApplicationStatus } from '../../features/model/application.models';
import { NodeNow, memoryLevel } from '../../features/model/installation-now.models';
import { stackPath } from '../../features/stacks/data/stack-links';
import { Problem, problemsLink } from '../../features/model/problem.models';
import { Usual } from './usual';

export type Condition = 'well' | 'slow' | 'down' | 'unwell' | 'moving' | 'stopped';

const CONDITIONS: Partial<Record<ApplicationStatus, Condition>> = {
  running: 'well',
  failed: 'down',
  degraded: 'unwell',
  waiting_for_room: 'unwell',
  stopped: 'stopped',
};

const WORDS: Record<Condition, string> = {
  well: 'Running well',
  slow: 'Slow',
  down: 'Down',
  unwell: 'Struggling',
  moving: 'Changing',
  stopped: 'Stopped',
};

const UNFINISHED = 'Setup not finished';
const WAITS = 'Waiting for a server with room';

const WARNS: ReadonlySet<Condition> = new Set(['slow', 'unwell']);

/** Worth a look, but not grave. */
export const warns = ({ condition, problem }: Pick<AppNow, 'condition' | 'problem'>): boolean =>
  problem ? problem.severity !== 'critical' : WARNS.has(condition);

/** How slow one application is, against what is usual for it. */
export interface Slowness {
  readonly seconds: number;
  readonly usual: Usual;
}

export interface AppNow {
  readonly id: string;
  readonly name: string;
  readonly projectId: string | null;
  readonly clusterId: string;
  readonly condition: Condition;
  readonly word: string;
  readonly slowness: Slowness | null;
  /** Set for a stack: what it is made of, by name. */
  readonly stack?: { readonly id: string; readonly parts: readonly string[] };
  /** Why it is not well, when Flui knows. */
  readonly problem: Problem | null;
}

/** These happen to an app that runs: they do not say why one does not. */
const RUNS_ANYWAY: ReadonlySet<Problem['cause']> = new Set([
  'slow',
  'memory_high',
  'schedule',
  'queue',
  'backup',
]);
/** An app this young may only need a moment. */
const YOUNG_MS = 3 * 60_000;

/** A stack is as young as the newest of its parts, whenever somebody grouped them. */
const youngOf = ({ stackId, components, createdAt }: AppGroupView, now: number): boolean => {
  const born = stackId ? components.map((c) => c.createdAt) : [createdAt];
  return now - Math.max(...born.map((at) => Date.parse(at))) < YOUNG_MS;
};

function conditionOf(
  group: AppGroupView,
  slowness: Slowness | null,
  problem: Problem | null,
  now: number,
): Condition {
  const own = CONDITIONS[group.status] ?? 'moving';
  if (own === 'unwell' && group.status === 'degraded' && !problem && youngOf(group, now)) {
    return 'moving';
  }
  if ((own === 'well' || own === 'moving') && problem?.severity === 'critical') return 'unwell';
  if (own === 'well' && group.setupUnfinished) return 'unwell';
  return own === 'well' && slowness ? 'slow' : own;
}

function wordOf(group: AppGroupView, condition: Condition, problem: Problem | null): string {
  if ((condition === 'down' || condition === 'unwell') && problem) return problem.short;
  if (group.status === 'waiting_for_room') return WAITS;
  if (condition === 'unwell' && group.status === 'running') return UNFINISHED;
  return condition === 'moving' && group.status === 'degraded' ? 'Starting' : WORDS[condition];
}

export function appNow(
  group: AppGroupView,
  slow: ReadonlyMap<string, Slowness>,
  problems: readonly Problem[] = [],
  now = Date.now(),
): AppNow {
  const main = group.primaryComponentId ?? group.components[0]?.id ?? group.id;
  const slowness = group.components.map((c) => slow.get(c.id)).find((s) => !!s) ?? null;
  const parts = new Set([main, ...group.components.map((c) => c.id)]);
  const problem =
    problems.find(
      (p) => !p.endedAt && !RUNS_ANYWAY.has(p.cause) && !!p.subjectId && parts.has(p.subjectId),
    ) ?? null;
  const condition = conditionOf(group, slowness, problem, now);
  return {
    id: main,
    name: group.name,
    projectId: group.projectId ?? null,
    clusterId: group.clusterId,
    condition,
    word: wordOf(group, condition, problem),
    slowness,
    ...(group.stackId
      ? { stack: { id: group.stackId, parts: group.components.map((c) => c.name) } }
      : {}),
    problem: condition === 'down' || condition === 'unwell' ? problem : null,
  };
}

export interface Trouble {
  readonly key: string;
  readonly says: string;
  /** What to ask the assistant about it. */
  readonly question: string;
  readonly link: string;
  /** What opening it shows. */
  readonly act: string;
  readonly app?: AppNow;
}

const SAYS: Partial<Record<Condition, string>> = {
  down: 'is down',
  slow: 'is slow',
  unwell: 'is struggling',
};

const RANK: Condition[] = ['down', 'slow', 'unwell'];

export const appLink = (id: string): string => `/apps/applications/${id}`;
/** Where a line of the list leads. */
export const listLink = (app: AppNow): string =>
  app.stack ? stackPath(app.stack.id) : appLink(app.id);
const appProblems = (id: string): string => `${appLink(id)}/problems`;
export const serverLink = (node: Pick<NodeNow, 'clusterId' | 'node'>): string =>
  `/monitor/servers/${node.clusterId}/${encodeURIComponent(node.node)}`;

function troubleOf(app: AppNow): Trouble {
  if (app.problem) {
    return {
      key: app.id,
      says: `${app.problem.title}.`,
      question: `${app.problem.title}. What should I do?`,
      link: problemsLink(app.problem),
      act: 'See the problem',
      app,
    };
  }
  if (app.word === UNFINISHED) {
    return {
      key: app.id,
      says: `The setup of ${app.name} is not finished.`,
      question: `The setup of ${app.name} is not finished. What should I do?`,
      link: appLink(app.id),
      act: 'Finish it',
      app,
    };
  }
  const waits = app.word === WAITS;
  const says = waits ? 'is waiting for a server with room' : SAYS[app.condition]!;
  const slow = app.condition === 'slow';
  return {
    key: app.id,
    says: `${app.name} ${says}.`,
    question: waits
      ? `${app.name} ${says}. What should I do?`
      : `Why ${says.replace(/^is/, `is ${app.name}`)}?`,
    link: slow ? appLink(app.id) : appProblems(app.id),
    act: slow ? 'See the chart' : 'See the problem',
    app,
  };
}

export const gravePlaces = (problems: readonly Problem[]): Problem[] =>
  problems.filter(
    (p) => !p.endedAt && p.severity === 'critical' && p.subjectKind !== 'application',
  );

export function troublesOf(
  apps: readonly AppNow[],
  servers: readonly NodeNow[],
  needs: readonly NeedsYouItem[],
  problems: readonly Problem[] = [],
): Trouble[] {
  const ofApps = apps
    .filter((app) => SAYS[app.condition])
    .sort(
      (a, b) => RANK.indexOf(a.condition) - RANK.indexOf(b.condition) || +!a.problem - +!b.problem,
    )
    .map(troubleOf);
  const ofPlaces = gravePlaces(problems).map((p) => ({
    key: `${p.clusterId}/${p.subjectName}`,
    says: `${p.title}.`,
    question: `${p.title}. What should I do?`,
    link: problemsLink(p),
    act: 'See the problem',
  }));
  const told = new Set(ofPlaces.map((t) => t.key));
  const ofServers = servers
    .filter((node) => memoryLevel(node.memoryPercent) === 'bad')
    .map((node) => ({
      key: `${node.clusterId}/${node.node}`,
      says: `${node.node} is almost full.`,
      question: `What is using the memory of the server ${node.node}?`,
      link: serverLink(node),
      act: 'See the server',
    }))
    .filter((t) => !told.has(t.key));
  const others = needs
    .filter((item) => item.kind !== 'apps_without_backup' && item.level !== 'info')
    .map((item) => ({
      key: item.id,
      says: `${item.title.replace(/[.\s]+$/, '')}.`,
      question: `What should I do about this? ${item.title}`,
      link: item.action?.path ?? '/dashboard',
      act: 'Take a look',
    }));
  return [...ofApps, ...ofPlaces, ...ofServers, ...others];
}

export interface Headline {
  readonly first: string;
  readonly rest: string;
}

/** How much of the installation the answer is about. */
export type Known = 'all' | 'apps' | 'partly';

const NO_MORE: Record<Known, string> = {
  all: 'Everything else is fine.',
  apps: 'Nothing else needs a look.',
  partly: 'Flui cannot see the rest.',
};

export function headlineOf(
  troubles: readonly Trouble[],
  apps: number,
  known: Known = 'all',
): Headline {
  if (!troubles.length) {
    if (known === 'partly') {
      return { first: 'Flui cannot see everything.', rest: 'What it sees is fine.' };
    }
    return {
      first: known === 'all' ? 'Everything is fine.' : 'Your apps are fine.',
      rest: runningOf(apps),
    };
  }
  const more = troubles.length - 1;
  if (!more) return { first: troubles[0].says, rest: NO_MORE[known] };
  return {
    first: troubles[0].says,
    rest: more === 1 ? 'One more thing needs a look.' : `${more} more things need a look.`,
  };
}

function runningOf(apps: number): string {
  if (!apps) return 'None is running now.';
  return apps === 1 ? '1 app is running.' : `${apps} apps are running.`;
}
