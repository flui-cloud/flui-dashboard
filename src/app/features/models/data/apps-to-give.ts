import type { AppGroupView } from '../../model/application.models';
import { groupListOf, primaryComponentOf } from '../../model/workload-list';

/** What carries the questions of the others, and asks nothing itself. */
const GATEWAY = 'litellm';

export interface AppToGive {
  readonly id: string;
  readonly name: string;
}

/** An install of several parts goes by its own name, and its main part is the one that asks. */
export function mayBeGiven(
  groups: readonly AppGroupView[],
  clusterId: string,
  given: readonly string[],
): AppToGive[] {
  return groups
    .flatMap((group) => {
      const main = primaryComponentOf(group);
      const isOne =
        !!main &&
        main.clusterId === clusterId &&
        groupListOf(group) === 'applications' &&
        group.catalogSlug !== GATEWAY &&
        main.status !== 'deleted' &&
        !group.components.some((c) => given.includes(c.id));
      return isOne ? [{ id: main.id, name: group.name }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
