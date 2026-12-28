import type { ClonePlan, InstancePlan } from './copies.service';
import type { CopyPlan } from './copy-draft';

const gib = (mebibytes: number): string => `${+(mebibytes / 1024).toFixed(1)} GiB`;
const amount = (mebibytes: number): string =>
  mebibytes < 1024 ? `${mebibytes} MiB` : gib(mebibytes);

export function needText({ cpuMillicores, memoryMi, storageMi }: CopyPlan['need']): string {
  const cores = +(cpuMillicores / 1000).toFixed(2);
  const parts = [`${cores} ${cores === 1 ? 'core' : 'cores'}`, `${amount(memoryMi)} of memory`];
  if (storageMi) parts.push(`${amount(storageMi)} of volumes`);
  return `It needs ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}.`;
}

/** What has no room is refused by the API, in its own words. */
export function roomText(room: CopyPlan['room']): string {
  if (room === 'now') return 'There is room for it now.';
  if (room === 'new_server') {
    return 'There is no room for it now: it waits for a server to be added, which may cost money.';
  }
  return '';
}

export function countsText({ counted, limits }: Partial<InstancePlan>): string | null {
  if (!counted || !limits) return null;
  return `Temporary instances now: ${counted.stack} of ${limits.perStack} for this stack, ${counted.project} of ${limits.perProject} in the project, ${counted.installation} of ${limits.perInstallation} in this installation.`;
}

/** Said of a permanent copy wherever its real data is. */
export const NOT_SEPARATE = 'Nothing separates its network from that of the original.';

/** Unless Flui says that they are apart: one from before it told leaves it out. */
export const mayReachOriginal = (told: boolean | null | undefined): boolean => told !== false;

const ABOUT_NETWORKS = /\bnetworks\b/;

/** What the API says of the networks, when nothing keeps a permanent copy and the original apart. */
export function networkNote({
  reachesOriginal,
  notes,
}: Partial<ClonePlan> & Pick<CopyPlan, 'notes'>): string | null {
  if (!reachesOriginal) return null;
  return notes.find((note) => ABOUT_NETWORKS.test(note)) ?? 'Nothing separates their networks.';
}
