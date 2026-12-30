import { AppGroupView, Application, getStatusLabel } from '../../model/application.models';
import { StatusTone } from '../../../ui/primitives/status';
import { statusToneOf } from '../../components/dashboard/home-state';
import { statusTone } from '../../components/application/applications-list-rows';
import { kindLabel } from '../../components/application/app-recap-header';
import { aggregateStatus } from '../../service/application.service';
import { instanceLink, stackPath } from './stack-links';
import type { StackDetail } from './stacks.service';

export interface StatusView {
  tone: StatusTone;
  label: string;
}

export interface StackLink {
  label: string;
  commands: string[];
  query: Record<string, string>;
}

export interface ComponentView {
  name: string;
  open: StackLink;
  /** The applications of an install made of several, each with a page of its own. */
  applications: (StackLink & { status: StatusView })[];
  kind: string;
  status: StatusView;
}

export interface SharedView {
  name: string;
  open: StackLink | null;
  text: string;
}

export interface NoticeView {
  message: string;
  canEdit: boolean;
}

/** The copy only when it is a temporary instance, which has a page of its own. */
export interface StopView {
  message: string;
  copy: string[] | null;
}

export function statusView(status: string): StatusView {
  return {
    tone: statusToneOf(statusTone(status)),
    label: getStatusLabel(status as Application['status']),
  };
}

/** The page of an application, with the way back to where it was opened from. */
export const applicationLink = (id: string, label: string, returnTo: string): StackLink => ({
  label,
  commands: ['/apps/applications', id],
  query: { returnTo },
});

export function stackStatus(stack: StackDetail): StatusView | null {
  const statuses = stack.components.flatMap((c) => c.applications.map((a) => a.status));
  return statuses.length ? statusView(aggregateStatus(statuses as Application['status'][])) : null;
}

export function componentViews(
  stack: StackDetail,
  groups: readonly AppGroupView[],
): ComponentView[] {
  const apps = new Map(groups.flatMap((g) => g.components.map((c) => [c.id, c] as const)));
  return stack.components
    .filter((component) => component.applications.length > 0)
    .map((component) => {
      const members = component.applications;
      const [first] = members;
      const several = members.length > 1;
      const install = several
        ? groups.find((g) => g.catalogInstallId === component.catalogInstallId)
        : undefined;
      return {
        name: component.name,
        open: install
          ? {
              label: install.name,
              commands: ['/apps/recap', install.id],
              query: { from: 'applications' },
            }
          : applicationLink(first.id, several ? component.name : first.name, stackPath(stack.id)),
        applications: several
          ? members.map((a) => ({
              ...applicationLink(a.id, a.name, stackPath(stack.id)),
              status: statusView(a.status),
            }))
          : [],
        kind: several ? 'Stack' : kindLabel(apps.get(first.id)?.kind),
        status: statusView(
          aggregateStatus(members.map((a) => a.status) as Application['status'][]),
        ),
      };
    });
}

export function sharedViews(stack: StackDetail): SharedView[] {
  const gone = stack.notices.filter((n) => n.kind === 'dependency-gone');
  const whyUnavailable = (name: string): string =>
    gone.some((n) => n.message.includes(`"${name}"`)) ? 'Deleted' : 'Not visible to you';
  return stack.sharedDependencies.map((d) => ({
    name: d.name,
    open: d.applicationId
      ? applicationLink(d.applicationId, d.applicationName ?? d.name, stackPath(stack.id))
      : null,
    text: d.unavailable ? whyUnavailable(d.name) : (d.address ?? ''),
  }));
}

/** What a change of the components or of the shared dependencies puts right. */
const SOLVED_BY_EDITING = new Set<string>(['undeclared-link', 'dependency-gone']);
const STOPPED = 'stopped-for-copy';

export const noticeViews = ({ notices }: Pick<StackDetail, 'notices'>): NoticeView[] =>
  notices
    .filter((n) => n.kind !== STOPPED)
    .map((n) => ({ message: n.message, canEdit: SOLVED_BY_EDITING.has(n.kind) }));

/** One for each copy that keeps applications of it stopped now, in the words of the API. */
export const stopsForCopy = ({ notices }: Pick<StackDetail, 'notices'>): StopView[] =>
  notices
    .filter((n) => n.kind === STOPPED)
    .map((n) => ({ message: n.message, copy: n.instanceId ? instanceLink(n.instanceId) : null }));

/** The applications by the names the person knows, for the text of a confirmation. */
export function applicationNames(stack: StackDetail): string {
  const names = stack.components.flatMap((c) => c.applications.map((a) => a.name));
  if (names.length <= 1) return names[0] ?? '';
  if (names.length > 6) return `${names.slice(0, 5).join(', ')} and ${names.length - 5} more`;
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** What leaves the repositories with the applications that do not stay. Null when nothing does. */
export function previewFilesGo(
  { previewFiles = [] }: Pick<StackDetail, 'previewFiles'>,
  staying: readonly string[] = [],
): string | null {
  const where = new Set(
    previewFiles.filter((f) => !staying.includes(f.applicationId)).map((f) => f.repository),
  );
  if (!where.size) return null;
  return `Flui also takes its preview files out of ${[...where].join(', ')}, or opens a pull request there.`;
}

/** What a stack is made of, and nothing of how its applications are doing. */
export const composition = ({ components, sharedDependencies }: StackDetail): string =>
  JSON.stringify([
    components
      .map((c) => [
        c.name,
        c.applications.map((a) => a.id).sort((a, b) => (a < b ? -1 : Number(a > b))),
      ])
      .sort(byName),
    sharedDependencies.map((d) => [d.name, d.applicationId ?? d.address ?? null]).sort(byName),
  ]);

const byName = ([one]: unknown[], [other]: unknown[]): number =>
  String(one) < String(other) ? -1 : 1;
