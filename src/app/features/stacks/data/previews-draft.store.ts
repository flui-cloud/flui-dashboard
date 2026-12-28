import { Injectable, computed, inject, signal } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import type { Placed } from './copies.service';
import {
  Delivery,
  PreviewSettings,
  PreviewsDraft,
  WorkflowChange,
  changedSince,
  differsFrom,
  draftOf,
  isOn,
  requestOf,
  touchesRepositories,
} from './previews-draft';
import { previewErrorText, wouldRemoveMore } from './previews-view';
import { Previews, PreviewsPlan, PreviewsService, SavedPreviews } from './previews.service';

const LOOK_AGAIN = 'Nothing was saved. Look at it again, then save.';

/** Where GitHub did not say which are closed, only the notes tell which may go. */
const goneText = ({ removesNow, notes }: PreviewsPlan): string =>
  JSON.stringify(
    removesNow === null
      ? notes
      : removesNow
          ?.map((gone) =>
            [
              gone.repository,
              gone.number,
              gone.instanceId,
              gone.backedUp,
              gone.notBackedUpBecause,
            ].join(' '),
          )
          .sort((a, b) => (a < b ? -1 : Number(a > b))),
  );

/** The settings somebody is changing: what they choose, what it would do, and what was done. */
@Injectable()
export class PreviewsDraftStore {
  private readonly previews = inject(PreviewsService);
  readonly masked = inject(MaskModeService).enabled;

  private stack: Placed | null = null;
  readonly read = signal<Previews | null>(null);
  readonly draft = signal<PreviewsDraft | null>(null);
  readonly plan = signal<PreviewsPlan | null>(null);
  readonly saved = signal<SavedPreviews | null>(null);
  readonly agreed = signal(false);
  readonly agreedToLose = signal(false);
  readonly working = signal(false);
  readonly error = signal<string | null>(null);
  /** Somebody else saved these settings meanwhile, and saving now would undo it. */
  readonly overtaken = signal(false);

  readonly touches = computed(() => !!this.draft() && touchesRepositories(this.draft()!));
  readonly on = computed(() => !!this.draft() && isOn(this.draft()!));
  readonly asksForAYes = computed(() => this.on() || this.touches());
  /** Since the plan was read, saving came to remove others: why nothing was saved. The plan is the new one. */
  readonly removesOthers = signal<string | null>(null);
  /** Also when GitHub could not say which. An older API leaves it out. */
  readonly removesNow = computed(() => {
    const gone = this.plan()?.removesNow;
    return gone === null || !!gone?.length;
  });
  /** Turning last backups off lets those go whose end came and that only waited for theirs. */
  readonly letsEndedGo = computed(() => !!this.read()?.lastBackup && !this.plan()?.lastBackup);
  /** Saving again what is on is how somebody takes it over in their own name. */
  readonly mayReview = computed(() => {
    const [read, draft] = [this.read(), this.draft()];
    if (!read || !draft || this.working() || this.overtaken()) return false;
    return this.touches() || differsFrom(read, draft) || isOn(draft);
  });
  readonly maySave = computed(
    () =>
      !!this.plan() &&
      !this.plan()!.blocked.length &&
      !this.working() &&
      !this.overtaken() &&
      !this.masked() &&
      (!this.asksForAYes() || this.agreed()) &&
      (!this.removesNow() || this.agreedToLose()),
  );

  async open(stack: Placed): Promise<void> {
    this.stack = { projectId: stack.projectId, id: stack.id };
    await this.load();
  }

  async load(): Promise<void> {
    await this.work('read', async () => {
      const now = await this.previews.read(this.stack!);
      this.read.set(now);
      this.draft.set(draftOf(now));
      this.plan.set(null);
      this.overtaken.set(false);
    });
  }

  set<K extends keyof PreviewSettings>(key: K, value: PreviewsDraft[K]): void {
    this.draft.update((draft) => draft && { ...draft, [key]: value });
  }

  setDelivery(delivery: Delivery): void {
    this.draft.update((draft) => draft && { ...draft, delivery });
  }

  setWorkflow(component: string, change: WorkflowChange | null): void {
    this.draft.update((draft) => {
      if (!draft) return draft;
      const workflows = { ...draft.workflows };
      if (change) workflows[component] = change;
      else delete workflows[component];
      return { ...draft, workflows };
    });
  }

  back(): void {
    this.plan.set(null);
    this.removesOthers.set(null);
    this.error.set(null);
  }

  async review(): Promise<void> {
    if (!this.mayReview()) return;
    await this.work('change', async () => {
      if (await this.wasOvertaken()) return;
      this.agreed.set(false);
      this.agreedToLose.set(false);
      this.removesOthers.set(null);
      this.plan.set(await this.previews.plan(this.stack!, requestOf(this.draft()!)));
    });
  }

  /** True once it is saved. */
  async save(): Promise<boolean> {
    if (!this.maySave()) return false;
    await this.work('change', async () => {
      if (await this.wasOvertaken()) return;
      const request = requestOf(this.draft()!);
      const agreed = this.plan()!.removesNow;
      const now = await this.previews.plan(this.stack!, request);
      if (goneText(now) !== goneText(this.plan()!)) return this.askAgain(now, LOOK_AGAIN);
      try {
        this.saved.set(
          await this.previews.save(this.stack!, {
            ...request,
            ...(agreed
              ? { removes: agreed.map(({ repository, number }) => ({ repository, number })) }
              : {}),
          }),
        );
      } catch (error) {
        if (!wouldRemoveMore(error)) throw error;
        const later = await this.previews.plan(this.stack!, request);
        this.askAgain(later, previewErrorText(error, 'change'));
      }
    });
    return !!this.saved();
  }

  private askAgain(now: PreviewsPlan, why: string): void {
    this.agreedToLose.set(false);
    this.removesOthers.set(why);
    this.plan.set(now);
  }

  private async wasOvertaken(): Promise<boolean> {
    const now = await this.previews.read(this.stack!);
    this.overtaken.set(changedSince(this.read()!, now));
    return this.overtaken();
  }

  private async work(doing: 'read' | 'change', run: () => Promise<void>): Promise<void> {
    this.working.set(true);
    this.error.set(null);
    try {
      await run();
    } catch (error) {
      this.error.set(previewErrorText(error, doing));
    } finally {
      this.working.set(false);
    }
  }
}
