import {
  Injectable,
  computed,
  inject,
  linkedSignal,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { ToastService } from '../../../shared/services/toast.service';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { ProjectsService } from '../../service/projects.service';
import { HeldInstancesConfirm } from '../ui/held-instances-dialog';
import { HeldInstance, heldBy } from './held-instances';
import { StackAccess } from './stack-access';
import { failedTitle, isGone, stackErrorText } from './stack-errors';
import {
  applicationNames,
  componentViews,
  noticeViews,
  previewFilesGo,
  sharedViews,
  stackStatus,
  stopsForCopy,
} from './stack-view';
import { InstanceDefaults, StackDetail, StacksService } from './stacks.service';
import { whileMoving } from './while-moving';

export type StackPageState = 'loading' | 'ready' | 'missing' | 'error';

/** One stack as its page and its editor read it. */
@Injectable()
export class StackPageStore {
  private readonly stacks = inject(StacksService);
  private readonly apps = inject(ApplicationService);
  private readonly clusters = inject(ClusterService);
  private readonly projects = inject(ProjectsService);
  private readonly access = inject(StackAccess);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly heldInstances = inject(HeldInstancesConfirm);

  private readonly asked = signal<{ id: string; projectId: string | null } | null>(null);
  private readonly answer = resource({
    params: () => this.asked() ?? undefined,
    loader: ({ params }) => this.stacks.read(params.id, params.projectId),
  });

  /** Stays while it is read again, also when that fails, until another stack is asked for. */
  private readonly known = linkedSignal<
    { asked: unknown; read: StackDetail | undefined },
    { asked: unknown; stack: StackDetail | null }
  >({
    source: () => ({
      asked: this.asked(),
      read: this.answer.hasValue() ? this.answer.value() : undefined,
    }),
    computation: ({ asked, read }, before) => ({
      asked,
      stack: read ?? (before?.value.asked === asked ? before!.value.stack : null),
    }),
  });

  readonly stack = computed(() => this.known().stack);
  readonly refreshing = computed(() => this.answer.isLoading());
  readonly state = computed<StackPageState>(() => {
    const error = this.answer.error();
    if (error && isGone(causeOf(error))) return 'missing';
    if (this.stack()) return 'ready';
    return error ? 'error' : 'loading';
  });
  readonly errorText = computed(() => {
    const error = this.answer.error();
    return error ? stackErrorText(causeOf(error), { doing: 'read' }) : null;
  });

  /** Until then nothing can be said about the applications: a page opened directly starts without them. */
  readonly listRead = computed(() => this.apps.applications().length > 0 || !this.apps.loading());

  readonly status = computed(() => this.from(stackStatus));
  readonly components = computed(
    () => this.from((s) => componentViews(s, this.apps.applicationGroups())) ?? [],
  );
  readonly shared = computed(() => this.from(sharedViews) ?? []);
  readonly notices = computed(() => this.from(noticeViews) ?? []);
  readonly stopped = computed(() => this.from(stopsForCopy) ?? []);
  readonly mayChange = computed(() => this.from((s) => this.access.mayChange(s)) ?? false);
  readonly clusterName = computed(
    () => this.clusters.clusters().find((c) => c.id === this.stack()?.clusterId)?.name ?? '',
  );
  readonly projectName = computed(
    () => this.projects.projects().find((p) => p.id === this.stack()?.projectId)?.name ?? '',
  );

  constructor() {
    whileMoving(
      () => this.stopped().length > 0 && !this.answer.isLoading(),
      () => this.answer.reload(),
    );
  }

  open(id: string, projectId: string | null): void {
    const listed = untracked(() => this.apps.listedGroups()).find((g) => g.stackId === id);
    this.asked.set({ id, projectId: projectId ?? listed?.projectId ?? null });
    if (untracked(() => this.apps.applications()).length === 0) this.reloadList();
    if (untracked(() => this.clusters.clusters()).length === 0) {
      this.clusters.loadClusters().catch(() => undefined);
    }
  }

  refresh(): void {
    this.answer.reload();
    this.reloadList();
  }

  /** The list keeps its own copy of the stacks: it is read again after each change. */
  reloadList(): void {
    this.apps.loadApplications().catch(() => undefined);
  }

  /** Throws what the API answered, for the dialog to show. */
  async rename(name: string): Promise<void> {
    const stack = this.stack();
    if (!stack) return;
    this.answer.set(await this.stacks.rename(stack, name));
    this.reloadList();
  }

  /** As it is now, for what replaces all of something others may have changed. Throws what the API answered. */
  async readAgain(): Promise<StackDetail> {
    const { id, projectId } = this.stack()!;
    const now = await this.stacks.read(id, projectId);
    this.answer.set(now);
    return now;
  }

  /** Throws what the API answered, for the dialog to show. */
  async setInstanceDefaults(defaults: InstanceDefaults): Promise<void> {
    const stack = this.stack();
    if (!stack) return;
    this.answer.set(await this.stacks.setInstanceDefaults(stack, defaults));
  }

  /** True once the stack is gone. */
  async dissolve(): Promise<boolean> {
    const stack = this.stack();
    if (!stack) return false;
    const names = applicationNames(stack);
    const agreed = await this.confirm.confirm({
      title: `Dissolve ${stack.name}?`,
      body: [
        `Only the group goes away. The applications stay in Flui and keep running, with their data and addresses: ${names}.`,
        previewFilesGo(stack),
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: 'Dissolve stack',
    });
    if (!agreed) return false;
    try {
      if (!(await this.dissolveWithInstances(stack))) return false;
    } catch (error) {
      this.toast.showError({
        title: failedTitle(error, 'The stack was not dissolved'),
        message: stackErrorText(error),
      });
      return false;
    }
    this.toast.showSuccess({
      title: `${stack.name} is dissolved`,
      message: 'Its applications are listed one by one again.',
    });
    this.reloadList();
    return true;
  }

  private async dissolveWithInstances(stack: StackDetail): Promise<boolean> {
    let held: readonly HeldInstance[] = [];
    for (;;) {
      try {
        await this.stacks.dissolve(
          stack,
          held.map((instance) => instance.id),
        );
        return true;
      } catch (error) {
        held = heldBy(error);
        if (!held.length) throw error;
      }
      const agreed = await this.heldInstances.ask({
        name: stack.name,
        held,
        confirmLabel: 'Remove and dissolve stack',
      });
      if (!agreed) return false;
    }
  }

  private from<T>(read: (stack: NonNullable<ReturnType<typeof this.stack>>) => T): T | null {
    const stack = this.stack();
    return stack ? read(stack) : null;
  }
}

/** A resource wraps what was thrown when it is not an Error; an HTTP answer is one of those. */
function causeOf(error: Error): unknown {
  return error.cause ?? error;
}
