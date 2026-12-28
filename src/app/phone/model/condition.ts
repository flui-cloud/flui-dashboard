import { NeedsYouItem } from '../../features/service/fleet.service';
import { AppGroupView, ApplicationStatus } from '../../features/model/application.models';
import { NodeNow, memoryLevel } from '../../features/model/installation-now.models';
import { stackPath } from '../../features/stacks/data/stack-links';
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

export const WARNS: ReadonlySet<Condition> = new Set(['slow', 'unwell']);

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
}

export function appNow(group: AppGroupView, slow: ReadonlyMap<string, Slowness>): AppNow {
  const main = group.primaryComponentId ?? group.components[0]?.id ?? group.id;
  const slowness = group.components.map((c) => slow.get(c.id)).find((s) => !!s) ?? null;
  const own = CONDITIONS[group.status] ?? 'moving';
  const condition = own === 'well' && slowness ? 'slow' : own;
  return {
    id: main,
    name: group.name,
    projectId: group.projectId ?? null,
    clusterId: group.clusterId,
    condition,
    word: WORDS[condition],
    slowness,
    ...(group.stackId
      ? { stack: { id: group.stackId, parts: group.components.map((c) => c.name) } }
      : {}),
  };
}

export interface Trouble {
  readonly key: string;
  readonly says: string;
  /** What to ask the assistant about it. */
  readonly question: string;
  readonly link: string;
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
export const serverLink = (node: Pick<NodeNow, 'clusterId' | 'node'>): string =>
  `/monitor/servers/${node.clusterId}/${encodeURIComponent(node.node)}`;

export function troublesOf(
  apps: readonly AppNow[],
  servers: readonly NodeNow[],
  needs: readonly NeedsYouItem[],
): Trouble[] {
  const ofApps = apps
    .filter((app) => SAYS[app.condition])
    .sort((a, b) => RANK.indexOf(a.condition) - RANK.indexOf(b.condition))
    .map((app) => ({
      key: app.id,
      says: `${app.name} ${SAYS[app.condition]}.`,
      question: `Why ${SAYS[app.condition]!.replace(/^is/, `is ${app.name}`)}?`,
      link: appLink(app.id),
      app,
    }));
  const ofServers = servers
    .filter((node) => memoryLevel(node.memoryPercent) === 'bad')
    .map((node) => ({
      key: `${node.clusterId}/${node.node}`,
      says: `${node.node} is almost full.`,
      question: `What is using the memory of the server ${node.node}?`,
      link: serverLink(node),
    }));
  const others = needs
    .filter((item) => item.kind !== 'apps_without_backup' && item.level !== 'info')
    .map((item) => ({
      key: item.id,
      says: `${item.title.replace(/[.\s]+$/, '')}.`,
      question: `What should I do about this? ${item.title}`,
      link: item.action?.path ?? '/dashboard',
    }));
  return [...ofApps, ...ofServers, ...others];
}

export interface Headline {
  readonly first: string;
  readonly rest: string;
  readonly act?: string;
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
  const act = troubles[0].app ? 'See what happened' : 'Take a look';
  if (!more) return { first: troubles[0].says, rest: NO_MORE[known], act };
  return {
    act,
    first: troubles[0].says,
    rest: more === 1 ? 'One more thing needs a look.' : `${more} more things need a look.`,
  };
}

function runningOf(apps: number): string {
  if (!apps) return 'None is running now.';
  return apps === 1 ? '1 app is running.' : `${apps} apps are running.`;
}
