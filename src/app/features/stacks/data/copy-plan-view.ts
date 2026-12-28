import type { InstancePlan } from './copies.service';
import type { CopyPlan } from './copy-draft';
import type { Mark } from './real-data';

const gib = (mebibytes: number): string => `${+(mebibytes / 1024).toFixed(1)} GiB`;
const amount = (mebibytes: number): string =>
  mebibytes < 1024 ? `${mebibytes} MiB` : gib(mebibytes);

export function needText({ cpuMillicores, memoryMi, storageMi }: CopyPlan['need']): string {
  const cores = +(cpuMillicores / 1000).toFixed(2);
  const parts = [`${cores} ${cores === 1 ? 'core' : 'cores'}`, `${amount(memoryMi)} of memory`];
  if (storageMi) parts.push(`${amount(storageMi)} of volumes`);
  return parts.join(', ');
}

/** What has no room is refused by the API, in its own words. */
export function roomState(room: CopyPlan['room']): Mark | null {
  if (room === 'none') return null;
  if (room === 'now') return { tone: 'success', label: 'Enough' };
  return room === 'new_server'
    ? { tone: 'warning', label: 'Waits for a new server, which may cost money' }
    : { tone: 'neutral', label: 'Not known' };
}

/** Where the fewest are left: the other limits are further away. */
export function countsText({ counted, limits }: Partial<InstancePlan>): string | null {
  if (!counted || !limits) return null;
  const [closest] = [
    { now: counted.stack, most: limits.perStack, where: 'in this stack' },
    { now: counted.project, most: limits.perProject, where: 'in this project' },
    { now: counted.installation, most: limits.perInstallation, where: 'in all' },
  ].sort((a, b) => a.most - a.now - (b.most - b.now));
  return `${closest.now} of ${closest.most} ${closest.where}`;
}

/** Said of a permanent copy wherever its real data is. */
export const NOT_SEPARATE = 'Nothing separates its network from that of the original.';

/** Unless Flui says that they are apart: one from before it told leaves it out. */
export const mayReachOriginal = (told: boolean | null | undefined): boolean => told !== false;
