import { ApplicationGroupDto } from '../../core/api/model/applicationGroupDto';
import {
  AppGroupView,
  Application,
  ApplicationGroupTypeEnum,
  ApplicationStatus,
} from './application.models';
import { workloadListOf } from './workload-list';

/** A saved stack as the grouped list names it, before its applications are matched to it. */
export interface StackRecord {
  id: string;
  name: string;
  clusterId: string;
  createdAt: string;
  url?: string;
  primaryComponentId?: string;
  memberIds: readonly string[];
}

export function stackRecordsOf(groups: readonly ApplicationGroupDto[]): StackRecord[] {
  return groups
    .filter((group) => !!group.stackId)
    .map((group) => ({
      id: group.stackId!,
      name: group.name,
      clusterId: group.clusterId,
      createdAt: group.createdAt,
      url: group.url,
      primaryComponentId: group.primaryComponentId,
      memberIds: group.components.map((c) => c.id),
    }));
}

/** A stack that holds catalog installs hides their own name and address: they have to be asked for. */
export function holdsInstalls(groups: readonly ApplicationGroupDto[]): boolean {
  return groups.some((group) => group.stackId && group.components.some((c) => c.catalogInstallId));
}

/** The groups inside a stack, when only the stack could be read: installs stay whole, under the name last seen. */
export function installsApart(
  group: ApplicationGroupDto,
  known: (installId: string) => Partial<ApplicationGroupDto> | undefined,
): ApplicationGroupDto[] {
  if (!group.stackId) return [group];
  const units = new Map<string, Application[]>();
  for (const app of group.components) {
    const key = app.catalogInstallId ?? app.id;
    units.set(key, [...(units.get(key) ?? []), app]);
  }
  return [...units].map(([id, components]) => {
    const seen = known(id);
    const whole = !!seen || components.length > 1;
    const { name, slug, category, createdAt, updatedAt } = components[0];
    return {
      type: whole ? ApplicationGroupTypeEnum.Composed : ApplicationGroupTypeEnum.Standalone,
      name,
      slug,
      category,
      createdAt,
      updatedAt,
      ...seen,
      id,
      clusterId: group.clusterId,
      status: group.status,
      componentCount: components.length,
      replicas: null,
      ...(whole ? { catalogInstallId: id } : {}),
      components,
    };
  });
}

/** What stands for the stack: an application before a data store, so the stack is listed with applications. */
function primaryIdOf(stack: StackRecord, members: readonly Application[]): string | undefined {
  const named = members.find((c) => c.id === stack.primaryComponentId);
  if (named && workloadListOf(named) === 'applications') return named.id;
  return (members.find((c) => workloadListOf(c) === 'applications') ?? named ?? members[0])?.id;
}

function without(group: AppGroupView, taken: ReadonlySet<string>): AppGroupView | null {
  const components = group.components.filter((c) => !taken.has(c.id));
  if (components.length === 0) return null;
  return components.length === group.components.length ? group : { ...group, components };
}

/** The groups as a list shows them: each saved stack once, holding the groups it is made of. */
export function withStacks(
  groups: AppGroupView[],
  stacks: readonly StackRecord[],
  aggregate: (statuses: ApplicationStatus[]) => ApplicationStatus,
): AppGroupView[] {
  const taken = new Set<string>();
  const stacked: AppGroupView[] = [];
  for (const stack of stacks) {
    const ids = new Set(stack.memberIds);
    const units = groups
      .map((group) => {
        const components = group.components.filter((c) => ids.has(c.id));
        return components.length ? { ...group, components } : null;
      })
      .filter((unit): unit is AppGroupView => !!unit);
    const components = units.flatMap((unit) => unit.components);
    if (components.length === 0) continue;
    components.forEach((c) => taken.add(c.id));
    const primaryComponentId = primaryIdOf(stack, components);
    const primary = components.find((c) => c.id === primaryComponentId)!;
    stacked.push({
      id: stack.id,
      type: ApplicationGroupTypeEnum.Composed,
      name: stack.name,
      status: aggregate(components.map((c) => c.status)),
      category: primary.category,
      clusterId: stack.clusterId,
      url: primaryComponentId === stack.primaryComponentId ? stack.url : primary.url,
      primaryComponentId,
      projectId: components.find((c) => c.projectId)?.projectId ?? null,
      createdAt: stack.createdAt,
      components,
      stackId: stack.id,
      setupUnfinished: units.some((unit) => unit.setupUnfinished),
      units,
    });
  }
  if (stacked.length === 0) return groups;
  return [
    ...stacked,
    ...groups
      .map((group) => without(group, taken))
      .filter((group): group is AppGroupView => !!group),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
