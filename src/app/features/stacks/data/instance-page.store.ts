import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { ClusterService } from '../../service/cluster.service';
import { AddressKey, CopiesService, Instance, InstanceDetail, Placed } from './copies.service';
import type { RealDataPlan } from './real-data';
import type { RealDataChoices, RealDataConfirmation } from './real-data-draft';
import { CopyAct, copyErrorText, isNewerCommit } from './copy-errors';
import type { CopyChoices } from './copy-draft';
import { goesBack, keepsNothing } from './instance-data-view';
import { goesAt, isMoving, isWaking, isWanted, moment, newEnds } from './instance-view';
import { failedTitle, isGone, isUnanswered } from './stack-errors';
import { StacksService } from './stacks.service';
import { whileMoving } from './while-moving';

/** One temporary instance as its page reads it, from its creation to the end. */
@Injectable()
export class InstancePageStore {
  private readonly copies = inject(CopiesService);
  private readonly permissions = inject(PermissionService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly clusters = inject(ClusterService);
  private readonly stacks = inject(StacksService);

  private readonly masked = inject(MaskModeService).enabled;

  private readonly asked = signal<{ id: string; projectId: string | null } | null>(null);
  private readonly answer = resource({
    params: () => {
      const asked = this.asked();
      return asked ? { ...asked, masked: this.masked() } : undefined;
    },
    loader: ({ params }) => this.read(params.id, params.projectId),
  });
  private readonly known = linkedSignal<InstanceDetail | undefined, InstanceDetail | null>({
    source: () => (this.answer.hasValue() ? this.answer.value() : undefined),
    computation: (now, before) => now ?? before?.value ?? null,
  });

  readonly instance = this.known.asReadonly();
  /** Changes only with the state itself, not with every reading. */
  readonly stage = computed(() => this.known()?.state);
  readonly refreshing = computed(() => this.answer.isLoading());
  readonly working = signal(false);
  /** What the API said when a newer commit was waiting for its data to be looked at. */
  readonly newerCommit = linkedSignal<string | undefined, string | null>({
    source: this.stage,
    computation: () => null,
  });
  readonly state = computed(() => {
    if (this.known()) return 'ready';
    const error = this.answer.error();
    if (!error) return 'loading';
    return isGone(error.cause ?? error) ? 'missing' : 'error';
  });
  readonly errorText = computed(() => {
    const error = this.answer.error();
    return error ? copyErrorText(error.cause ?? error, 'read') : null;
  });
  /** Only while it is there, and only where its addresses ask for a sign-in. */
  readonly mayAskKeys = computed(() => {
    const instance = this.known();
    return !!instance && this.wanted() && instance.signIn === true && !!instance.addresses?.length;
  });
  readonly clusterName = computed(
    () => this.clusters.clusters().find((c) => c.id === this.known()?.clusterId)?.name ?? '',
  );

  private readonly wanted = computed(() => {
    const instance = this.known();
    return !!instance && isWanted(instance.state);
  });
  private readonly mayDeploy = computed(() => this.permissions.can('app:deploy'));
  readonly mayRetry = computed(
    () => this.mayDeploy() && ['failed', 'needs_check'].includes(this.known()?.state ?? ''),
  );
  readonly asleep = computed(() => this.known()?.state === 'asleep');
  /** Why nothing can be done to what is in it for now. Its end and its removal do not wait. */
  readonly heldBySleep = computed(() => {
    const instance = this.known();
    if (this.asleep()) return 'Wake it up first';
    return instance && isWaking(instance) ? 'Once it is awake' : null;
  });
  readonly maySleep = computed(
    () => this.mayDeploy() && this.known()?.state === 'ready' && this.known()?.asleep !== undefined,
  );
  readonly mayWake = computed(() => this.mayDeploy() && this.asleep());
  /** Its data can be made again or put back whenever nothing is running on it. */
  readonly mayRenewData = computed(
    () =>
      this.mayRetry() || (this.mayDeploy() && (this.known()?.state === 'ready' || this.asleep())),
  );
  /** Copying what people wrote takes an API that can, and code that is of the stack. */
  readonly takesRealData = computed(() => {
    const instance = this.known();
    return (
      this.mayRenewData() &&
      instance?.realData !== undefined &&
      !!instance.stackId &&
      !instance.origin.pullRequest?.fork
    );
  });
  readonly mayCopyData = computed(() => this.permissions.can('data:copy'));
  readonly mayTakeRealData = computed(() => this.takesRealData() && this.mayCopyData());
  /** The copy of the data failed and was taken away: trying again would find nothing. */
  readonly emptied = computed(() => this.known()?.realData?.state === 'cleared');
  /** When its data was saved, while that can be put back. */
  readonly savedAt = computed(() => (this.mayRenewData() && this.known()?.data.savedAt) || null);
  /** Putting saved data of the original back is copying it once more. */
  readonly mayRestore = computed(() => !this.known()?.realData?.saved || this.mayCopyData());
  readonly mayChange = computed(() => this.wanted() && this.mayDeploy());
  /** Whoever may release the applications of the stack: whether this can be released is said beside it. */
  readonly mayRelease = computed(() => this.wanted() && this.mayDeploy());
  readonly mayExtend = computed(() => this.mayChange() && newEnds(this.known()!).length > 0);
  readonly mayRemove = computed(
    () =>
      (this.wanted() || this.known()?.state === 'removal_blocked') &&
      this.permissions.can('app:delete'),
  );
  /** One whose removal waits for a last backup: to try it again, or go without. */
  readonly mayAnswerLastBackup = computed(
    () => !!this.known()?.lastBackup && this.permissions.can('app:delete'),
  );
  readonly mayAbandon = computed(
    () => this.known()?.state === 'removal_blocked' && this.permissions.can('cluster:manage'),
  );

  constructor() {
    whileMoving(
      () => {
        const instance = this.known();
        return !!instance && isMoving(instance);
      },
      () => this.refresh(),
    );
  }

  open(id: string, projectId: string | null): void {
    this.asked.set({ id, projectId });
    if (this.clusters.clusters().length === 0) {
      this.clusters.loadClusters().catch(() => undefined);
    }
  }

  refresh(): void {
    if (!this.answer.isLoading()) this.answer.reload();
  }

  /** Throws what the API answered, for the dialog to show. */
  async extend(expiresAt: string): Promise<void> {
    const instance = await this.copies.extend(this.place(), expiresAt);
    this.known.set(instance);
    this.toast.showSuccess(`It goes away on ${moment(goesAt(instance))}`);
  }

  addressKeys(): Promise<AddressKey[]> {
    return this.copies.addressKeys(this.place());
  }

  /** Throws what the API answered, for the dialog to show. */
  async changeVersions(
    versions: CopyChoices['versions'],
    data: { dataChecked?: boolean; saveData?: boolean },
  ): Promise<void> {
    this.known.set(await this.copies.changeVersions(this.place(), versions, data));
  }

  /** Whether an update can save its data first. When Flui cannot tell, the API says it. */
  async canSaveData(): Promise<boolean> {
    if (this.known()?.state !== 'ready') return false;
    try {
      const { volumes, volumesKnown } = await this.copies.removalOf(this.place());
      return volumes.length > 0 || !volumesKnown;
    } catch {
      return true;
    }
  }

  async recreateData(): Promise<void> {
    await this.renewData('Start again with empty data?', keepsNothing, 'Start again', (place) =>
      this.copies.recreateData(place),
    );
  }

  planRealData(choices: RealDataChoices): Promise<RealDataPlan> {
    return this.copies.planRealData(this.place(), choices);
  }

  /** Throws what the API answered, for the dialog to show. */
  async takeRealData(request: RealDataConfirmation): Promise<void> {
    try {
      this.known.set(await this.copies.takeRealData(this.place(), request));
    } catch (error) {
      if (isUnanswered(error)) this.refresh();
      throw error;
    }
  }

  async restoreData(): Promise<void> {
    const data = this.known()?.data;
    if (!this.savedAt() || !data || !this.mayRestore()) return;
    await this.renewData('Restore saved data?', goesBack(data), 'Restore', (place) =>
      this.copies.restoreData(place),
    );
  }

  async sleep(): Promise<void> {
    const instance = this.known();
    if (!instance) return;
    const agreed = await this.confirm.confirm({
      title: `Put ${instance.name} to sleep?`,
      body: instance.addresses?.length
        ? 'Its data and addresses stay. A visit wakes it up. It still goes away at its end.'
        : 'Its data stays. Somebody has to wake it up here. It still goes away at its end.',
      confirmLabel: 'Put to sleep',
    });
    if (!agreed) return;
    await this.act('change', 'It is still awake', async () => {
      this.known.set(await this.copies.sleep(this.place()));
    });
  }

  /** Without room it stays asleep, and the instance itself says why. */
  wake(): Promise<void> {
    return this.act('change', 'It is still asleep', async () => {
      try {
        this.known.set(await this.copies.wake(this.place()));
      } catch (error) {
        this.refresh();
        throw error;
      }
    });
  }

  retry(dataChecked: boolean): Promise<void> {
    return this.act('change', 'Not started again', async () => {
      try {
        this.known.set(await this.copies.retry(this.place(), dataChecked));
      } catch (error) {
        if (!isNewerCommit(error)) throw error;
        this.newerCommit.set(copyErrorText(error, 'change'));
        this.refresh();
      }
    });
  }

  /** Throws what the API answered, for the dialog to show. */
  async remove(lastBackup?: boolean): Promise<void> {
    this.keep(await this.copies.remove(this.place(), lastBackup));
  }

  async abandon(): Promise<void> {
    const instance = this.known();
    if (!instance) return;
    const agreed = await this.confirm.confirm({
      title: `Stop waiting for the removal of ${instance.name}?`,
      body: 'What is left keeps using the cluster until somebody removes it by hand.',
      confirmLabel: 'Stop waiting',
      destructive: true,
    });
    if (!agreed) return;
    await this.act('abandon', 'Nothing changed', async () => {
      this.keep(await this.copies.abandon(this.place()));
    });
  }

  /** An address can lack the project, or name one the instance is not in: the others are tried too. */
  private async read(id: string, projectId: string | null): Promise<InstanceDetail> {
    let missing: unknown = null;
    const seek = async (place: string): Promise<InstanceDetail | null> => {
      try {
        return await this.copies.instance({ projectId: place, id });
      } catch (error) {
        if (!isGone(error) && (error as { status?: number }).status !== 403) throw error;
        missing ??= error;
        return null;
      }
    };
    const found = projectId ? await seek(projectId) : null;
    if (found) return found;
    for (const place of await this.stacks.projectIds()) {
      const there = place === projectId ? null : await seek(place);
      if (there) return there;
    }
    throw missing ?? new HttpErrorResponse({ status: 404 });
  }

  place(): Placed {
    const { id, projectId } = this.known()!;
    return { id, projectId: projectId ?? this.asked()?.projectId ?? '' };
  }

  /** The short answer of an act has no components: those on screen stay until it is read again. */
  private keep(instance: Instance): void {
    this.known.update((before) => (before ? { ...before, ...instance } : before));
  }

  private async renewData(
    title: string,
    lost: string,
    confirmLabel: string,
    run: (place: Placed) => Promise<InstanceDetail>,
  ): Promise<void> {
    const agreed = await this.confirm.confirm({
      title,
      body: `${lost}\nThe stack does not change.`,
      confirmLabel,
      destructive: true,
    });
    if (!agreed) return;
    await this.act('change', 'Its data was not changed', async () => {
      this.known.set(await run(this.place()));
    });
  }

  private async act(doing: CopyAct, title: string, run: () => Promise<void>): Promise<void> {
    this.working.set(true);
    try {
      await run();
    } catch (error) {
      this.toast.showError({
        title: failedTitle(error, title),
        message: copyErrorText(error, doing),
      });
    } finally {
      this.working.set(false);
    }
  }
}
