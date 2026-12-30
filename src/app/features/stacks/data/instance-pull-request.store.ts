import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, linkedSignal, resource } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ToastService } from '../../../shared/services/toast.service';
import { InstancePageStore } from './instance-page.store';
import { PreviewsService, PullRequest } from './previews.service';
import { goesOn, isPullRequestClosed, previewErrorText } from './previews-view';
import { failedTitle } from './stack-errors';
import { whileMoving } from './while-moving';

/**
 * The pull request of an instance whose data needs a check. Its correction is a newer commit, so
 * once the data is good its last commit runs, not the one that stopped.
 */
@Injectable()
export class InstancePullRequest {
  private readonly page = inject(InstancePageStore);
  private readonly previews = inject(PreviewsService);
  private readonly toast = inject(ToastService);
  readonly masked = inject(MaskModeService).enabled;

  private readonly about = computed(() => {
    const instance = this.page.instance();
    const made = instance?.origin.pullRequest;
    return instance?.state === 'needs_check' && instance.stackId && made
      ? {
          stack: { projectId: this.page.place().projectId, id: instance.stackId },
          number: made.number,
          repository: made.repository,
        }
      : undefined;
  });
  /** Read again with every reading of the instance. */
  private readonly answer = resource({
    params: () => this.about(),
    loader: async ({ params: { stack, number, repository } }) => {
      const { pullRequests } = await this.previews.read(stack);
      return (
        pullRequests.find((pr) => pr.number === number && pr.repository === repository) ?? null
      );
    },
  });
  private readonly row = linkedSignal<
    { asked: boolean; read: PullRequest | null | undefined },
    PullRequest | null
  >({
    source: () => ({
      asked: !!this.about(),
      read: this.answer.hasValue() ? this.answer.value() : undefined,
    }),
    computation: ({ asked, read }, before) =>
      asked ? (read === undefined ? (before?.value ?? null) : read) : null,
  });
  /** It cannot be asked for, so the instance itself is tried again. Forgotten when a newer commit waits. */
  private readonly refused = linkedSignal({
    source: () => `${this.page.stage()} ${this.page.newerCommit()}`,
    computation: () => false,
  });

  readonly now = this.row.asReadonly();
  readonly building = computed(() => this.row()?.state === 'building');
  readonly looking = computed(() => !this.row() && this.answer.isLoading());
  /** Whether going on means its last commit. */
  readonly leads = computed(() => {
    if (!this.about() || this.refused()) return false;
    const state = this.row()?.state;
    return !!this.page.newerCommit() || (state !== 'closed' && state !== 'not_followed');
  });

  constructor() {
    whileMoving(
      () => !!this.row() && goesOn(this.row()!),
      () => this.page.refresh(),
    );
  }

  /** Whoever calls it has looked at the data. True once Flui took it. */
  async runLastCommit(): Promise<boolean> {
    const about = this.about();
    if (!about || this.page.working()) return false;
    this.page.working.set(true);
    try {
      const { stack, number, repository } = about;
      this.row.set(await this.previews.ask(stack, { number, repository, dataChecked: true }));
      this.page.newerCommit.set(null);
      return true;
    } catch (error) {
      if (isPullRequestClosed(error) || (error as HttpErrorResponse).status === 403) {
        this.page.newerCommit.set(null);
        this.refused.set(true);
      }
      this.toast.showError({
        title: failedTitle(error, 'Not started again'),
        message: previewErrorText(error, 'ask'),
      });
      return false;
    } finally {
      this.page.working.set(false);
      this.page.refresh();
    }
  }
}
