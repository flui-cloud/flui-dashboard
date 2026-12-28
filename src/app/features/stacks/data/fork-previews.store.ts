import { Injectable, computed, inject, signal } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import type { Placed } from './copies.service';
import type { Delivery } from './previews-draft';
import { previewErrorText, previewPlanErrorText } from './previews-view';
import { ForksPlan, Previews, PreviewsService, SavedForks } from './previews.service';

/** An administrator deciding whether, and where, code of other repositories may run for a stack. */
@Injectable()
export class ForkPreviewsStore {
  private readonly previews = inject(PreviewsService);
  readonly masked = inject(MaskModeService).enabled;

  private stack: Placed | null = null;
  readonly read = signal<Previews | null>(null);
  readonly clusterId = signal('');
  readonly delivery = signal<Delivery>('push');
  readonly plan = signal<ForksPlan | null>(null);
  readonly agreed = signal(false);
  readonly planning = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly overtaken = signal(false);
  readonly saved = signal<SavedForks | null>(null);

  readonly maySave = computed(
    () =>
      !!this.plan() &&
      !this.plan()!.blocked.length &&
      this.agreed() &&
      !this.planning() &&
      !this.saving() &&
      !this.overtaken() &&
      !this.masked(),
  );

  async open(stack: Placed): Promise<void> {
    this.stack = { projectId: stack.projectId, id: stack.id };
    this.error.set(null);
    try {
      const now = await this.previews.read(this.stack);
      this.read.set(now);
      this.overtaken.set(false);
      await this.choose(now.forks?.clusterId ?? this.clusterId());
    } catch (error) {
      this.error.set(previewErrorText(error, 'read'));
    }
  }

  /** What is read before deciding is about this one cluster. */
  async choose(clusterId: string): Promise<void> {
    this.clusterId.set(clusterId);
    this.plan.set(null);
    this.agreed.set(false);
    this.error.set(null);
    this.planning.set(!!clusterId);
    if (!clusterId) return;
    try {
      const plan = await this.previews.planForks(this.stack!, { clusterId });
      if (this.clusterId() === clusterId) this.plan.set(plan);
    } catch (error) {
      if (this.clusterId() === clusterId) this.error.set(previewPlanErrorText(error, 'forks'));
    } finally {
      if (this.clusterId() === clusterId) this.planning.set(false);
    }
  }

  /** True once it is saved. */
  async save(): Promise<boolean> {
    if (!this.maySave()) return false;
    this.saving.set(true);
    this.error.set(null);
    try {
      const { forks } = await this.previews.read(this.stack!);
      this.overtaken.set(forks?.at !== this.read()!.forks?.at);
      if (this.overtaken()) return false;
      this.saved.set(
        await this.previews.allowForks(this.stack!, {
          clusterId: this.plan()!.clusterId,
          delivery: this.delivery(),
        }),
      );
      return true;
    } catch (error) {
      this.error.set(previewErrorText(error, 'forks'));
      return false;
    } finally {
      this.saving.set(false);
    }
  }
}
