// Hand-written: the API field is newer than the last client generation.
export interface AppAccess {
  tabs: string[];
  readOnly: boolean;
  showcase: boolean;
  /** False when values, consoles and shells of this application are closed to the caller. */
  dataAccess: boolean;
}

export function accessOf(app: unknown): AppAccess | null {
  const candidate = (app as { access?: unknown } | null | undefined)?.access;
  if (!candidate || typeof candidate !== 'object') return null;
  const { tabs, readOnly, showcase, dataAccess } = candidate as Partial<AppAccess>;
  if (!Array.isArray(tabs)) return null;
  return { tabs, readOnly: !!readOnly, showcase: !!showcase, dataAccess: dataAccess !== false };
}

/** Flui publishes, backs up and removes the applications of a temporary instance with the instance itself. */
const HELD_BY_THE_INSTANCE: ReadonlySet<string> = new Set(['dns', 'gateway', 'snapshots']);

export const isTemporary = (app: { stackInstanceId?: string | null } | null | undefined): boolean =>
  !!app?.stackInstanceId;

const SECTIONS_THE_API_DOES_NOT_LIST: ReadonlySet<string> = new Set(['diagnoses', 'debug-pods']);

// Older instances send no access summary: show everything, the API still guards each route.
export function allowsTab(access: AppAccess | null, route: string): boolean {
  if (!access?.tabs || SECTIONS_THE_API_DOES_NOT_LIST.has(route)) return true;
  return access.tabs.includes(route);
}

export function opensTab(
  app: { stackInstanceId?: string | null } | null | undefined,
  route: string,
): boolean {
  return allowsTab(accessOf(app), route) && !(isTemporary(app) && HELD_BY_THE_INSTANCE.has(route));
}
