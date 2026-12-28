export const STACKS_ROUTE = '/apps/stacks';

export const NEW_STACK_LINK: string[] = [STACKS_ROUTE, 'new'];

export const IMPORT_STACK_LINK: string[] = [STACKS_ROUTE, 'import'];

export function stackLink(stackId: string): string[] {
  return [STACKS_ROUTE, stackId];
}

export function editStackLink(stackId: string): string[] {
  return [STACKS_ROUTE, stackId, 'edit'];
}

export const INSTANCES_ROUTE = '/apps/stack-instances';

export function instancesLink(stackId: string): string[] {
  return [STACKS_ROUTE, stackId, 'instances'];
}

export function newInstanceLink(stackId: string): string[] {
  return [STACKS_ROUTE, stackId, 'new-instance'];
}

export function previewsLink(stackId: string): string[] {
  return [STACKS_ROUTE, stackId, 'previews'];
}

export function editPreviewsLink(stackId: string): string[] {
  return [STACKS_ROUTE, stackId, 'edit-previews'];
}

export function forkPreviewsLink(stackId: string): string[] {
  return [STACKS_ROUTE, stackId, 'fork-previews'];
}

export function cloneStackLink(stackId: string): string[] {
  return [STACKS_ROUTE, stackId, 'clone'];
}

/** It has a page of its own because it can outlive its stack. */
export function instanceLink(instanceId: string): string[] {
  return [INSTANCES_ROUTE, instanceId];
}

/** The project a stack is in, so its page need not look for it. */
export function stackQuery(projectId: string | null | undefined): Record<string, string> {
  return projectId ? { project: projectId } : {};
}

export function stackPath(stackId: string): string {
  return `${STACKS_ROUTE}/${stackId}`;
}
