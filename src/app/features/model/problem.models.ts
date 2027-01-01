import { signInsLink } from './log.models';
import { ProblemDto } from '../../core/api/model/problemDto';
import { CrashDiagnosis } from './crash-diagnosis.models';
import { formatCpuFromMc } from './k8s-quantities';

export type Problem = ProblemDto;

export type ProblemSubject =
  | { readonly kind: 'application'; readonly id: string }
  | { readonly kind: 'server'; readonly cluster: string; readonly name: string }
  | { readonly kind: 'cluster'; readonly id: string };

export interface ProblemWay {
  readonly label: string;
  readonly link: string;
  /** The section of the application it opens, which not everyone may see. */
  readonly section?: string;
  readonly query?: Record<string, string>;
}

const OF_APP: Partial<Record<ProblemDto.PlaceEnum, { label: string; route: string }>> = {
  logs: { label: 'Open the logs', route: 'logs' },
  monitoring: { label: 'Open Monitoring', route: 'monitoring' },
  resources: { label: 'Change its resources', route: 'resources' },
  configuration: { label: 'Open Configuration', route: 'configuration' },
  versions: { label: 'See its versions', route: 'revisions' },
  address: { label: 'Open DNS', route: 'dns' },
  schedules: { label: 'Open Schedules', route: 'schedules' },
  messaging: { label: 'Open Messaging', route: 'messaging' },
  backups: { label: 'Open Backup', route: 'snapshots' },
};

/** Where to go to do something about a problem. The cluster of an app is known by its own page only. */
export function wayOut(
  problem: Problem,
  clusterId: string | null | undefined = problem.clusterId,
): ProblemWay | null {
  if (problem.subjectKind === 'application') {
    if (problem.place === 'scaling') {
      return clusterId
        ? { label: 'See what the cluster can do', link: `/cluster/${clusterId}/scaling` }
        : null;
    }
    const way = OF_APP[problem.place];
    if (!way || !problem.subjectId) return null;
    return {
      label: way.label,
      link: `/apps/applications/${problem.subjectId}/${way.route}`,
      section: way.route,
    };
  }
  if (problem.subjectKind === 'installation') return ofInstallation(problem);
  if (clusterId && problem.place === 'scaling') {
    return { label: 'Open Scaling', link: `/cluster/${clusterId}/scaling` };
  }
  if (problem.cause === 'server_attempts' && clusterId) {
    return { label: 'See who tried', link: signInsLink(clusterId, problem.subjectName) };
  }
  if (problem.cause === 'server_access' || problem.cause === 'server_attempts') {
    return { label: 'Open Security', link: '/management/security' };
  }
  return clusterId ? { label: 'See its servers', link: `/cluster/${clusterId}/nodes` } : null;
}

const ofInstallation = (problem: Problem): ProblemWay =>
  problem.place === 'backups'
    ? { label: 'Open Backups', link: '/management/backup' }
    : { label: 'Open Platform components', link: '/infrastructure/platform-components' };

/** The page that tells the whole of it. */
export function problemsLink(problem: Problem): string {
  if (problem.subjectKind === 'application' && problem.subjectId) {
    return `/apps/applications/${problem.subjectId}/problems`;
  }
  if (problem.subjectKind === 'installation' || !problem.clusterId) {
    return ofInstallation(problem).link;
  }
  return problem.subjectKind === 'server'
    ? `/monitor/servers/${problem.clusterId}/${encodeURIComponent(problem.subjectName)}/problems`
    : `/cluster/${problem.clusterId}/problems`;
}

const ICONS: Partial<Record<ProblemDto.CauseEnum, string>> = {
  no_room: 'lucideServer',
  out_of_memory: 'lucideMemoryStick',
  memory_high: 'lucideMemoryStick',
  server_memory: 'lucideMemoryStick',
  configuration: 'lucideSettings',
  image: 'lucideDownload',
  server_images: 'lucideDownload',
  server_names: 'lucideGlobe',
  unreachable: 'lucideGlobe',
  volume_full: 'lucideHardDrive',
  server_disk: 'lucideHardDrive',
  slow: 'lucideActivity',
  server_cpu: 'lucideActivity',
  keeps_stopping: 'lucideRefreshCw',
  server_down: 'lucideCloudOff',
  schedule: 'lucideClock',
};

export const problemIcon = (cause: ProblemDto.CauseEnum): string =>
  ICONS[cause] ?? 'lucideTriangleAlert';

/** Causes that a measure over time shows better than words. */
export const MEASURE_OF: Partial<
  Record<ProblemDto.CauseEnum, 'speed' | 'errors' | 'cpu' | 'memory'>
> = {
  out_of_memory: 'memory',
  memory_high: 'memory',
  slow: 'speed',
  errors: 'errors',
};

export interface EvidenceFact {
  readonly label: string;
  readonly value: string;
}

export interface Evidence {
  readonly facts: readonly EvidenceFact[];
  /** What the platform answered, word by word. */
  readonly message: string | null;
  readonly lines: string | null;
  /** The change Flui can make once somebody accepts it. */
  readonly change: string | null;
  readonly query: Record<string, string> | undefined;
}

const LAST_LINES = 12;
/** The moment in front of every line takes half of a phone, and the page says when already. */
const WRITTEN_AT = /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)\s+/;

export function saySpace(cpuMillicores: number, memoryMi: number): string {
  const memory = memoryMi >= 1024 ? `${+(memoryMi / 1024).toFixed(1)} GB` : `${memoryMi} MB`;
  const cpu = cpuMillicores >= 1000 ? `${+(cpuMillicores / 1000).toFixed(2)}` : '';
  return `${cpu || formatCpuFromMc(cpuMillicores) || '0'} CPU, ${memory}`;
}

export function evidenceOf(diagnosis: CrashDiagnosis): Evidence {
  const { evidence: e, suggestedAction: action, resolvedAt } = diagnosis;
  const facts: EvidenceFact[] = [];
  if (e.asks) {
    facts.push({ label: 'It reserves', value: saySpace(e.asks.cpuMillicores, e.asks.memoryMi) });
  }
  if (e.missingResource) facts.push({ label: 'Missing', value: e.missingResource.name });
  if (e.missingEnvVar) facts.push({ label: 'Missing variable', value: e.missingEnvVar });
  if (diagnosis.category === 'crash_loop' && typeof e.exitCode === 'number') {
    facts.push({ label: 'Exit code', value: `${e.exitCode}` });
  }
  const written = e.logsSnippet?.trimEnd().split('\n').slice(-LAST_LINES) ?? [];
  const lines = written.map((line) => line.replace(WRITTEN_AT, '')).join('\n');
  const message = e.asks ? '' : (e.events?.find((event) => event.message)?.message ?? '');
  const accepts = action?.type === 'resources' && !resolvedAt;
  return {
    facts,
    message: message.trim() || null,
    lines: lines.trim() ? lines : null,
    change: accepts ? action.message : null,
    query: queryOf(e),
  };
}

function queryOf(e: CrashDiagnosis['evidence']): Record<string, string> | undefined {
  if (e.missingEnvVar) return { focusVar: e.missingEnvVar };
  if (!e.missingResource) return undefined;
  return { missingKind: e.missingResource.kind, missingName: e.missingResource.name };
}

/** "for 12 minutes": how long something has lasted, the way it is said. */
export function sayFor(from: string | number, to: string | number = Date.now()): string {
  const minutes = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000);
  if (minutes < 1) return 'less than a minute';
  if (minutes < 60) return minutes === 1 ? '1 minute' : `${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return hours === 1 ? '1 hour' : `${hours} hours`;
  return `${Math.round(hours / 24)} days`;
}
