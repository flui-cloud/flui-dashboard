import { Injectable, computed, inject, signal } from '@angular/core';
import type { ClusterModelsDto } from '../../../core/api/model/clusterModelsDto';
import { poll } from '../../../core/state/poll';
import { storedSignal } from '../../../core/state/stored-signal';
import { ClusterStatus, isControlClusterType } from '../../model/cluster.models';
import { ClusterService } from '../../service/cluster.service';
import { ModelsService } from './models.service';
import { refusal } from './refusal';

const LOOK_AGAIN_MS = 5_000;

@Injectable()
export class ClusterModelsStore {
  private readonly api = inject(ModelsService);
  private readonly clusterList = inject(ClusterService);
  private readonly chosen = storedSignal<string | null>('models-cluster', null);
  private turn = 0;
  private reading = 0;

  readonly clusters = computed(() =>
    this.clusterList.clusters().filter((c) => c.id && c.status === ClusterStatus.ACTIVE),
  );
  /** The one chosen last, or the first that runs applications and not Flui. */
  readonly cluster = computed(() => {
    const all = this.clusters();
    return (
      all.find((c) => c.id === this.chosen()) ??
      all.find((c) => !isControlClusterType(c.clusterType)) ??
      all[0] ??
      null
    );
  });
  readonly models = signal<ClusterModelsDto | null>(null);
  /** The cluster `models` is of: the one chosen can change under it. */
  private readonly shownId = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly clustersRead = signal(false);
  readonly busy = signal(false);

  constructor() {
    poll(() => {
      const isComing =
        this.models()?.gateway === 'starting' ||
        this.models()?.applications.some((a) => a.state === 'waiting');
      if (isComing && !this.reading) void this.load();
    }, LOOK_AGAIN_MS);
  }

  async open(): Promise<void> {
    this.error.set(null);
    try {
      await this.clusterList.loadClusters();
      this.clustersRead.set(true);
    } catch (error) {
      this.error.set(refusal(error));
      return;
    }
    await this.load();
  }

  async choose(id: string): Promise<void> {
    this.chosen.set(id);
    this.models.set(null);
    this.error.set(null);
    await this.load();
  }

  async load(): Promise<void> {
    const id = this.cluster()?.id;
    if (!id) return;
    const turn = ++this.turn;
    this.reading++;
    try {
      const models = await this.api.onCluster(id);
      if (turn !== this.turn) return;
      this.models.set(models);
      this.shownId.set(id);
      this.error.set(null);
    } catch (error) {
      if (turn === this.turn) this.error.set(refusal(error));
    } finally {
      this.reading--;
    }
  }

  async removeGateway(): Promise<string | null> {
    const id = this.shownId();
    if (!id) return null;
    this.busy.set(true);
    try {
      await this.api.removeGateway(id);
      await this.load();
      return null;
    } catch (error) {
      return refusal(error);
    } finally {
      this.busy.set(false);
    }
  }
}
