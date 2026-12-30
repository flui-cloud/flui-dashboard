import {
  Injectable,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ClusterStatus } from '../../model/cluster.models';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { ProjectsService } from '../../service/projects.service';
import { stackErrorText } from './stack-errors';
import { importRows, sharedRows } from './stack-import-view';
import { StackImport, StacksService } from './stacks.service';

/** The API refuses a longer file; a bigger one is not even read here. */
const MAX_FILE_BYTES = 1_000_000;

export interface PickedFile {
  readonly name: string;
  readonly text: string;
}

/** A stack file on its way in: what it would create, what is missing, and what came of it. */
@Injectable()
export class StackImportStore {
  private readonly stacks = inject(StacksService);
  private readonly apps = inject(ApplicationService);
  private readonly clusterList = inject(ClusterService);
  private readonly projectList = inject(ProjectsService);
  private readonly mask = inject(MaskModeService);

  readonly projects = this.projectList.projects;
  readonly clusters = computed(() =>
    this.clusterList.clusters().filter((c) => c.status === ClusterStatus.ACTIVE),
  );
  readonly applications = this.apps.applications;
  readonly loaded = signal(false);

  readonly file = signal<PickedFile | null>(null);
  readonly projectId = linkedSignal<string>(() => onlyOf(this.projects()));
  readonly clusterId = linkedSignal<string>(() => onlyOf(this.clusters()));
  readonly onControlPlane = signal(false);
  private readonly values = signal<Record<string, Record<string, string>>>({});
  private readonly shared = signal<Record<string, string>>({});
  /** Every variable a value was asked for: one that has its value now can still be corrected. */
  private readonly asked = signal<Record<string, readonly string[]>>({});

  readonly doing = signal<'check' | 'import' | null>(null);
  readonly error = signal<string | null>(null);
  readonly outcome = signal<StackImport | null>(null);
  /** What was answered no longer matches what is on screen. */
  readonly stale = signal(false);

  readonly rows = computed(() => importRows(this.outcome(), this.asked()));
  readonly sharedRows = computed(() => sharedRows(this.outcome()));
  readonly variablesHidden = this.mask.enabled;
  /** With one server there is nowhere else for data kept on a server. */
  readonly oneServer = computed(
    () => this.clusters().find((c) => c.id === this.clusterId())?.nodeCount === 1,
  );
  readonly ready = computed(() => !!this.file() && !!this.projectId() && !!this.clusterId());
  readonly mayStart = computed(() => {
    const outcome = this.outcome();
    return !!outcome?.planOnly && outcome.ok && !this.stale() && !this.doing();
  });
  readonly done = computed(() => {
    const outcome = this.outcome();
    return !!outcome && !outcome.planOnly && outcome.ok;
  });

  constructor() {
    let masked = this.mask.enabled();
    effect(() => {
      if (this.mask.enabled() === masked) return;
      masked = !masked;
      untracked(() => {
        this.asked.set({});
        if (this.outcome()?.planOnly) void this.check();
      });
    });
  }

  async load(): Promise<void> {
    if (this.projects().length === 0) this.projectList.loadProjects();
    await Promise.all([
      this.clusterList.loadClusters().catch(() => undefined),
      this.apps.loadApplications().catch(() => undefined),
    ]);
    this.loaded.set(true);
  }

  async pick(file: File): Promise<void> {
    this.forget();
    this.file.set(null);
    if (file.size > MAX_FILE_BYTES) {
      this.error.set('This file is too large to be a stack file.');
      return;
    }
    this.file.set({ name: file.name, text: await file.text() });
    await this.check();
  }

  async place(where: { projectId?: string; clusterId?: string }): Promise<void> {
    if (where.projectId !== undefined) this.projectId.set(where.projectId);
    if (where.clusterId !== undefined) {
      this.clusterId.set(where.clusterId);
      this.onControlPlane.set(false);
    }
    this.outcome.set(null);
    this.error.set(null);
    await this.check();
  }

  allowControlPlane(allowed: boolean): void {
    this.onControlPlane.set(allowed);
    this.stale.set(!!this.outcome());
  }

  valueOf(component: string, variable: string): string {
    return this.values()[component]?.[variable] ?? '';
  }

  setValue(component: string, variable: string, value: string): void {
    this.values.update((all) => ({
      ...all,
      [component]: withEntry(all[component] ?? {}, variable, value),
    }));
    this.stale.set(true);
  }

  chosenFor(dependency: string): string {
    return this.shared()[dependency] ?? '';
  }

  choose(dependency: string, applicationId: string): void {
    this.shared.update((all) => withEntry(all, dependency, applicationId));
    this.stale.set(true);
  }

  async check(): Promise<void> {
    if (this.ready()) await this.ask('check');
  }

  async start(): Promise<void> {
    if (!this.ready()) return;
    await this.ask('import');
    this.apps.loadApplications().catch(() => undefined);
  }

  private async ask(doing: 'check' | 'import'): Promise<void> {
    if (this.doing()) return;
    this.doing.set(doing);
    this.error.set(null);
    try {
      const outcome = await this.stacks.import(this.projectId(), {
        manifest: this.file()!.text,
        clusterId: this.clusterId(),
        planOnly: doing === 'check',
        values: this.values(),
        sharedDependencies: this.shared(),
        allowMasterPlacement: this.onControlPlane(),
      });
      this.outcome.set(outcome);
      if (!this.mask.enabled()) this.asked.update((all) => askedNow(all, outcome));
      this.stale.set(false);
    } catch (error) {
      this.error.set(stackErrorText(error, { doing: 'import' }));
      if (doing === 'check') this.outcome.set(null);
      else this.stale.set(true);
    } finally {
      this.doing.set(null);
    }
  }

  private forget(): void {
    this.outcome.set(null);
    this.error.set(null);
    this.stale.set(false);
    this.values.set({});
    this.shared.set({});
    this.asked.set({});
  }
}

function askedNow(
  before: Record<string, readonly string[]>,
  { components }: StackImport,
): Record<string, readonly string[]> {
  const now = { ...before };
  for (const { name, missingVariables } of components) {
    now[name] = [...new Set([...(now[name] ?? []), ...missingVariables])];
  }
  return now;
}

function onlyOf(places: readonly { id?: string }[]): string {
  return places.length === 1 ? (places[0].id ?? '') : '';
}

/** An empty value takes the entry away. */
function withEntry(
  all: Record<string, string>,
  key: string,
  value: string,
): Record<string, string> {
  const next = { ...all, [key]: value };
  if (!value) delete next[key];
  return next;
}
