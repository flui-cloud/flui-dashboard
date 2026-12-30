import { Injectable, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CopiesService, Instance } from './copies.service';
import { Previews, PreviewsService, PullRequest, SavedForks } from './previews.service';
import { Delivery, isOn } from './previews-draft';
import {
  goesOn,
  isUntouched,
  previewErrorText,
  repositoriesOf,
  shortCommit,
} from './previews-view';
import { StackAccess } from './stack-access';
import { StackPageStore } from './stack-page.store';
import { isWithoutStacks } from './stack-errors';
import { whileMoving } from './while-moving';

/** The previews of the stack on screen, read again while a pull request is on its way. */
@Injectable()
export class PreviewsStore {
  private readonly previews = inject(PreviewsService);
  private readonly copies = inject(CopiesService);
  private readonly page = inject(StackPageStore);
  private readonly access = inject(StackAccess);
  private readonly toast = inject(ToastService);
  private readonly sandbox = inject(SandboxService);
  private readonly mask = inject(MaskModeService);
  private readonly permissions = inject(PermissionService);

  readonly stack = this.page.stack;
  readonly masked = this.mask.enabled;
  private readonly answer = resource({
    params: () => {
      const stack = this.stack();
      return stack?.saved && !this.sandbox.inSandbox()
        ? { projectId: stack.projectId, id: stack.id, masked: this.masked() }
        : undefined;
    },
    loader: ({ params }) => this.previews.read(params),
  });
  private readonly known = linkedSignal<Previews | undefined, Previews | null>({
    source: () => (this.answer.hasValue() ? this.answer.value() : undefined),
    computation: (now, before) => now ?? before?.value ?? null,
  });

  /** Read with every reading of the previews. One that is not known is asked for as any other, and waits. */
  private readonly instances = resource({
    params: () => {
      const stack = this.stack();
      return stack && this.known()?.pullRequests.some((pr) => pr.instanceId)
        ? { projectId: stack.projectId, id: stack.id }
        : undefined;
    },
    loader: ({ params }) => this.copies.instances(params),
  });
  private readonly doubtful = linkedSignal<Instance[] | undefined, ReadonlySet<string>>({
    source: () => (this.instances.hasValue() ? this.instances.value() : undefined),
    computation: (read, before) =>
      read
        ? new Set(read.filter((i) => i.state === 'needs_check').map((i) => i.id))
        : (before?.value ?? new Set()),
  });

  readonly now = this.known.asReadonly();
  readonly state = computed(() => {
    if (this.known()) return 'ready';
    const error = this.answer.error();
    if (error) return isWithoutStacks(error.cause ?? error) ? 'too-old' : 'error';
    return this.answer.isLoading() ? 'loading' : 'unavailable';
  });
  readonly errorText = computed(() => {
    const error = this.answer.error();
    return error ? previewErrorText(error.cause ?? error, 'read') : null;
  });
  readonly on = computed(() => !!this.known() && isOn(this.known()!));
  readonly untouched = computed(() => !!this.known() && isUntouched(this.known()!, this.on()));
  readonly repositories = computed(() => (this.known() ? repositoriesOf(this.known()!) : []));
  readonly mayChange = computed(() => !!this.stack() && this.access.mayChange(this.stack()!));
  /** One pull request is asked for whatever the settings are, once a repository is set up. */
  readonly mayAsk = computed(
    () =>
      !!this.stack() &&
      this.access.mayCopyThis(this.stack()!) &&
      this.repositories().length > 0 &&
      !this.masked(),
  );
  readonly isAdmin = this.permissions.isAdmin;
  /** Whose code runs, and where, is for an administrator to say. Whoever may change the stack can say no. */
  readonly mayAllowForks = computed(() => this.isAdmin() && !this.masked());
  readonly withClosed = signal(false);
  readonly pullRequests = computed(() =>
    (this.known()?.pullRequests ?? []).filter(
      (pr) => this.withClosed() || pr.state !== 'closed' || !!pr.instanceId,
    ),
  );
  readonly closed = computed(
    () => this.known()?.pullRequests.some((pr) => pr.state === 'closed' && !pr.instanceId) ?? false,
  );

  constructor() {
    whileMoving(
      () => !!this.known()?.pullRequests.some(goesOn),
      () => this.refresh(),
    );
  }

  refresh(): void {
    if (!this.answer.isLoading()) this.answer.reload();
  }

  /** Throws what the API answered, for the dialog to show. */
  async stopForks(delivery: Delivery): Promise<SavedForks> {
    const { projectId, id } = this.stack()!;
    const saved = await this.previews.stopForks({ projectId, id }, delivery);
    this.known.set(saved);
    return saved;
  }

  /** Its instance stopped on data that may be half changed: a person looks at it before anything runs there. */
  inDoubt({ number, repository }: Pick<PullRequest, 'number' | 'repository'>): boolean {
    const row = this.known()?.pullRequests.find(
      (pr) => pr.number === number && pr.repository === repository,
    );
    return !!row?.instanceId && row.state !== 'closed' && this.doubtful().has(row.instanceId);
  }

  /** Throws what the API answered, for the dialog to show. */
  async ask(number: number, repository: string | undefined, dataChecked = false): Promise<void> {
    const { projectId, id } = this.stack()!;
    const asked = await this.previews.ask(
      { projectId, id },
      { number, ...(repository ? { repository } : {}), ...(dataChecked ? { dataChecked } : {}) },
    );
    this.known.update((before) => before && { ...before, pullRequests: first(asked, before) });
    this.toast.showSuccess({
      title: `Asked for a preview of #${asked.number}`,
      message: asked.note ?? `Flui goes on by itself with commit ${shortCommit(asked.commit)}.`,
    });
    this.refresh();
  }
}

const first = (asked: PullRequest, { pullRequests }: Previews): PullRequest[] => [
  asked,
  ...pullRequests.filter((pr) => pr.number !== asked.number || pr.repository !== asked.repository),
];
