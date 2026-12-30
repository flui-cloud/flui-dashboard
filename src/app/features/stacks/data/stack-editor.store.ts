import { Injectable, computed, inject, signal } from '@angular/core';
import { ApplicationService } from '../../service/application.service';
import { SetStackComponentsDto } from '../../../core/api/model/setStackComponentsDto';
import {
  Candidate,
  Choice,
  DraftComponent,
  DraftDependency,
  Proposal,
  candidatesFrom,
  componentsOf,
  dependenciesOf,
  draftOf,
  freeName,
  nameProblem,
  proposalsFrom,
  requestOf,
  shareableFrom,
} from './stack-draft';
import { StackDetail, StacksService } from './stacks.service';

export type SuggestionsState = 'idle' | 'loading' | 'ready' | 'error';

/** Applications whose links are read when an existing stack is opened for a change. */
const MAX_ASKED = 10;

/** One stack being put together or changed. Nothing is saved until the page sends `request()`. */
@Injectable()
export class StackEditorStore {
  private readonly apps = inject(ApplicationService);
  private readonly stacks = inject(StacksService);

  private readonly place = signal<{ projectId: string; clusterId: string } | null>(null);
  private readonly before = signal<DraftDependency[] | null>(null);
  private readonly proposals = signal<{ components: Proposal[]; shared: Proposal[] }>({
    components: [],
    shared: [],
  });
  private round = 0;

  readonly components = signal<readonly DraftComponent[]>([]);
  readonly dependencies = signal<readonly DraftDependency[]>([]);
  readonly suggestions = signal<SuggestionsState>('idle');

  /** Taken out in this edit: still in the stack for the list, and free to come back. */
  private readonly removed = signal<readonly DraftComponent[]>([]);

  readonly candidates = computed(() => candidatesFrom(this.apps.listedGroups()));

  private readonly inUse = computed(
    () =>
      new Set([
        ...this.components().flatMap((c) => c.applicationIds),
        ...this.dependencies().flatMap((d) => (d.applicationId ? [d.applicationId] : [])),
      ]),
  );

  private readonly names = computed(() => [
    ...this.components().map((c) => c.name),
    ...this.dependencies().map((d) => d.name),
  ]);

  private unused(applicationIds: readonly string[]): boolean {
    return !applicationIds.some((id) => this.inUse().has(id));
  }

  readonly proposedComponents = computed(() =>
    this.proposals().components.filter((p) => this.unused(p.applicationIds)),
  );
  readonly proposedShared = computed(() =>
    this.proposals().shared.filter((p) => this.unused(p.applicationIds)),
  );

  /** The other applications of the same project and cluster, which nothing proposed. */
  readonly others = computed(() => {
    const place = this.place();
    const proposed = new Set(this.proposedComponents().flatMap((p) => p.applicationIds));
    const here = this.candidates().filter(
      (c) => c.projectId === place?.projectId && c.clusterId === place.clusterId,
    );
    const known = new Set(here.map((c) => c.applicationId));
    return [...here, ...this.removed().filter((c) => !known.has(c.applicationId))].filter(
      (c) => this.unused(c.applicationIds) && !c.applicationIds.some((id) => proposed.has(id)),
    );
  });

  /** Any application can be shared, whatever project, cluster or stack it is in. */
  readonly shareable = computed(() => {
    const proposed = new Set(this.proposedShared().flatMap((p) => p.applicationIds));
    return shareableFrom(this.apps.applicationGroups()).filter(
      (c) => this.unused(c.applicationIds) && !c.applicationIds.some((id) => proposed.has(id)),
    );
  });

  readonly problems = computed(
    () =>
      new Map(
        this.components().map((c) => [c.applicationId, nameProblem(c.name, this.names())] as const),
      ),
  );
  readonly dependencyProblems = computed(
    () => new Map(this.dependencies().map((d) => [d, nameProblem(d.name, this.names())] as const)),
  );
  readonly valid = computed(
    () =>
      this.components().length > 0 &&
      ![...this.problems().values(), ...this.dependencyProblems().values()].some(Boolean),
  );

  /** With one masked address the whole list stays as it is: it can only be sent whole. */
  readonly sharedLocked = computed(() => this.dependencies().some((d) => d.masked));

  /** What the page calls the application the API names by its slug. */
  readonly nameOf = (slug: string): string | undefined => {
    const id = this.apps
      .applicationGroups()
      .flatMap((g) => g.components)
      .find((c) => c.slug === slug)?.id;
    return this.components().find((c) => !!id && c.applicationIds.includes(id))?.title;
  };

  request(): SetStackComponentsDto {
    return requestOf(this.components(), this.dependencies(), this.before());
  }

  projectId(): string | null {
    return this.place()?.projectId ?? null;
  }

  /** Begins a stack from one application, with everything it is linked to already in it. */
  async startFrom(candidate: Candidate): Promise<void> {
    this.place.set({ projectId: candidate.projectId, clusterId: candidate.clusterId });
    this.before.set(null);
    this.removed.set([]);
    this.components.set([draftOf(candidate, [])]);
    this.dependencies.set([]);
    if (!(await this.suggestFor(candidate.projectId, [candidate.applicationId]))) return;
    for (const proposal of this.proposedComponents()) {
      if (!proposal.readOnly) this.add(proposal);
    }
  }

  async open(stack: StackDetail): Promise<void> {
    this.place.set({ projectId: stack.projectId, clusterId: stack.clusterId });
    this.components.set(componentsOf(stack, this.apps.applicationGroups()));
    const dependencies = dependenciesOf(stack);
    this.dependencies.set(dependencies);
    this.before.set(dependencies);
    await this.suggestFor(
      stack.projectId,
      this.components()
        .slice(0, MAX_ASKED)
        .map((c) => c.applicationId),
    );
  }

  add(source: Choice): void {
    if (!this.unused(source.applicationIds)) return;
    this.components.update((all) => [...all, draftOf(source, this.names(), source.reasons ?? [])]);
  }

  share(source: Choice): void {
    if (!this.unused(source.applicationIds)) return;
    this.dependencies.update((all) => [
      ...all,
      {
        name: freeName(source.title, this.names()),
        title: source.title,
        applicationId: source.applicationId,
        hidden: false,
        masked: false,
        gone: false,
      },
    ]);
  }

  shareAddress(name: string, address: string): void {
    this.dependencies.update((all) => [
      ...all,
      { name, title: address, address, hidden: false, masked: false, gone: false },
    ]);
  }

  rename(applicationId: string, name: string): void {
    this.components.update((all) =>
      all.map((c) => (c.applicationId === applicationId ? { ...c, name: name.trim() } : c)),
    );
  }

  renameShared(dependency: DraftDependency, name: string): void {
    this.dependencies.update((all) =>
      all.map((d) => (d === dependency ? { ...d, name: name.trim() } : d)),
    );
  }

  remove(applicationId: string): void {
    const gone = this.components().filter((c) => c.applicationId === applicationId);
    this.removed.update((all) => [
      ...all.filter((c) => c.applicationId !== applicationId),
      ...gone.map((c) => ({ ...c, reasons: [] })),
    ]);
    this.components.update((all) => all.filter((c) => c.applicationId !== applicationId));
  }

  unshare(dependency: DraftDependency): void {
    this.dependencies.update((all) => all.filter((d) => d !== dependency));
  }

  /** True when the answer is the one still waited for. */
  private async suggestFor(projectId: string, applicationIds: string[]): Promise<boolean> {
    const round = ++this.round;
    this.proposals.set({ components: [], shared: [] });
    this.suggestions.set('loading');
    const answers = await Promise.allSettled(
      applicationIds.map((id) => this.stacks.suggestions(projectId, id)),
    );
    if (round !== this.round) return false;
    const read = answers.flatMap((a) => (a.status === 'fulfilled' ? [a.value] : []));
    this.proposals.set(proposalsFrom(read, this.apps.applicationGroups()));
    this.suggestions.set(read.length < answers.length ? 'error' : 'ready');
    return true;
  }
}
