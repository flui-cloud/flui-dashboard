import { AppRevisionResponseDto } from '../../../core/api/model/appRevisionResponseDto';
import { shortCommit, shortImageId, withoutDigest } from '../../model/image-ref';
import { imageTag } from './app-recap-view';

export interface RollbackChange {
  readonly what: string;
  readonly now: string;
  readonly after: string;
}

interface Amounts {
  readonly cpu?: { limit?: string };
  readonly memory?: { limit?: string };
}

const UNKNOWN = 'Not known';

const amounts = (revision: AppRevisionResponseDto): Amounts =>
  (revision.resourcesSnapshot as Amounts | undefined) ?? {};

const LINES: readonly {
  what: string;
  read: (r: AppRevisionResponseDto) => string;
}[] = [
  {
    what: 'Version',
    read: (r) => (r.imageRef ? imageTag(r.imageRef) || withoutDigest(r.imageRef) : UNKNOWN),
  },
  { what: 'Commit', read: (r) => (r.commitSha ? shortCommit(r.commitSha) : UNKNOWN) },
  { what: 'Image', read: (r) => (r.imageDigest ? shortImageId(r.imageDigest) : UNKNOWN) },
  { what: 'Copies', read: (r) => (r.replicas == null ? UNKNOWN : String(r.replicas)) },
  { what: 'CPU limit', read: (r) => amounts(r).cpu?.limit ?? UNKNOWN },
  { what: 'Memory limit', read: (r) => amounts(r).memory?.limit ?? UNKNOWN },
];

/** What is different at an earlier version. Without one that runs, only what it had is known. */
export function rollbackChanges(
  target: AppRevisionResponseDto,
  running: AppRevisionResponseDto | null,
): RollbackChange[] {
  return LINES.map(({ what, read }) => ({
    what,
    now: running ? read(running) : UNKNOWN,
    after: read(target),
  })).filter(({ what, now, after }) => what === 'Version' || now !== after);
}

/** Variables are compared by name: their values go back as well, and are never shown. */
export function variableChanges(
  target: AppRevisionResponseDto,
  running: AppRevisionResponseDto | null,
): { back: string[]; gone: string[] } {
  if (!target.envKeys || !running?.envKeys) return { back: [], gone: [] };
  const then = new Set(target.envKeys);
  const now = new Set(running.envKeys);
  return {
    back: [...then].filter((name) => !now.has(name)),
    gone: [...now].filter((name) => !then.has(name)),
  };
}
