import { Injectable, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ToastService } from '../../../shared/services/toast.service';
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

  /** Throws what the API answered, for the dialog to show. */
  async ask(number: number, repository: string | undefined): Promise<void> {
    const { projectId, id } = this.stack()!;
    const asked = await this.previews.ask(
      { projectId, id },
      { number, ...(repository ? { repository } : {}) },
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
