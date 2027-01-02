import { Injectable, computed, inject, signal } from '@angular/core';
import type { ClusterModelsDto } from '../../../core/api/model/clusterModelsDto';
import type { GiveModelsDto } from '../../../core/api/model/giveModelsDto';
import type { ModelAccessDto } from '../../../core/api/model/modelAccessDto';
import type { ModelUseDto } from '../../../core/api/model/modelUseDto';
import { PermissionService } from '../../../core/services/permission.service';
import { poll } from '../../../core/state/poll';
import { refusedForNoWorker } from '../../model/control-server';
import { AppRuntimeService } from '../../service/app-runtime.service';
import { amount, choicesOf, grouped, leavesFor } from './model-view';
import { ModelsService } from './models.service';
import { refusal } from './refusal';

const LOOK_AGAIN_MS = 5_000;
export const LEAST_TOKENS = 1000;

export interface Opened {
  readonly id: string;
  readonly clusterId: string;
  /** This person may look at the application and change nothing of it. */
  readonly readOnly?: boolean;
}

const written = (limit: number | null | undefined): string => (limit ? grouped(limit) : '');

@Injectable()
export class AppModelsStore {
  private readonly api = inject(ModelsService);
  private readonly runtime = inject(AppRuntimeService);
  private readonly permissions = inject(PermissionService);
  private turn = 0;
  private looking = false;

  readonly app = signal<Opened | null>(null);
  readonly read = signal(false);
  readonly access = signal<ModelAccessDto | null>(null);
  readonly cluster = signal<ClusterModelsDto | null>(null);
  readonly use = signal<readonly ModelUseDto[] | null>(null);
  readonly error = signal<string | null>(null);

  readonly chosen = signal<readonly string[]>([]);
  readonly tokens = signal('');
  readonly requests = signal('');
  readonly names = signal<{ address: string; key: string; model: string }>({
    address: '',
    key: '',
    model: '',
  });
  readonly needsControlServer = signal(false);
  readonly onControlServer = signal(false);
  readonly busy = signal(false);
  readonly refused = signal<string | null>(null);

  readonly mayManage = computed(
    () =>
      !this.app()?.readOnly &&
      (this.permissions.isAdmin() || this.permissions.can('integration:manage')),
  );
  readonly sources = computed(() => this.cluster()?.sources ?? []);
  readonly choices = computed(() => choicesOf(this.sources(), this.access()?.models));
  readonly leaves = computed(() => leavesFor(this.chosen(), this.sources()));
  readonly tokensLimit = computed(() => amount(this.tokens(), LEAST_TOKENS));
  readonly requestsLimit = computed(() => amount(this.requests(), 1));
  /** The application is told one model, at its start: another one is read only at the next. */
  readonly readsAgain = computed(() => {
    const before = this.access();
    if (!before || this.namesChanged()) return true;
    return !before.setIn && before.models[0] !== this.chosen()[0];
  });
  readonly maySave = computed(
    () =>
      !this.busy() &&
      this.chosen().length > 0 &&
      this.tokensLimit() !== undefined &&
      this.requestsLimit() !== undefined &&
      (!this.needsControlServer() || this.onControlServer()),
  );
  /** What reaches the models did not install: giving them again installs another. */
  readonly unreachable = computed(() => !!this.access() && this.cluster()?.gateway === 'failed');
  readonly restarts = computed(() => this.readsAgain() && this.cluster()?.gateway === 'running');

  constructor() {
    poll(() => {
      const isWaiting = this.access()?.state === 'waiting' && !this.busy();
      if (isWaiting && !this.looking) void this.lookAgain();
    }, LOOK_AGAIN_MS);
  }

  async open(app: Opened): Promise<void> {
    const turn = ++this.turn;
    if (this.app()?.id !== app.id) {
      this.read.set(false);
      this.access.set(null);
      this.cluster.set(null);
      this.use.set(null);
    }
    this.app.set(app);
    this.error.set(null);
    try {
      const [access, cluster] = await Promise.all([
        this.api.of(app.id),
        this.mayManage() ? this.api.onCluster(app.clusterId) : null,
      ]);
      if (turn !== this.turn) return;
      this.cluster.set(cluster);
      this.fill(access);
      this.read.set(true);
      await this.readUse(turn);
    } catch (error) {
      if (turn === this.turn) this.error.set(refusal(error));
    }
  }

  pick(model: string): void {
    this.chosen.update((now) =>
      now.includes(model) ? now.filter((m) => m !== model) : [...now, model],
    );
  }

  askFirst(model: string): void {
    this.chosen.update((now) => [model, ...now.filter((m) => m !== model)]);
  }

  /** Whether it was saved, and whether the application was started again to read it. */
  async save(): Promise<'saved' | 'restarted' | 'preparing' | null> {
    const app = this.app();
    if (!app || !this.maySave()) return null;
    const isRead = this.readsAgain();
    return this.doing(async () => {
      const access = await this.api.give(app.id, this.asked());
      this.fill(access);
      void this.readUse(this.turn);
      this.needsControlServer.set(false);
      if (access.state === 'waiting') {
        this.cluster.update((cluster) => cluster && { ...cluster, gateway: 'starting' });
        return 'preparing';
      }
      return isRead && (await this.runtime.restart(app.id)) ? 'restarted' : 'saved';
    });
  }

  async takeAway(): Promise<boolean> {
    const app = this.app();
    if (!app) return false;
    const gone = await this.doing(async () => {
      await this.api.take(app.id);
      this.fill(null);
      this.use.set(null);
      this.runtime.loadRuntime(app.id);
      return true;
    });
    return gone === true;
  }

  async replaceKey(): Promise<'restarted' | 'preparing' | null> {
    const app = this.app();
    if (!app) return null;
    return this.doing(async () => {
      const access = await this.api.replaceKey(app.id);
      this.show(access);
      if (access.state === 'waiting') return 'preparing';
      return (await this.runtime.restart(app.id)) ? 'restarted' : null;
    });
  }

  async newKeyToPaste(): Promise<{ address?: string; key?: string }> {
    const { address, key, ...access } = await this.api.replaceKey(this.app()!.id, true);
    this.show(access);
    return { address, key };
  }

  private async lookAgain(): Promise<void> {
    const app = this.app();
    const turn = this.turn;
    if (!app) return;
    this.looking = true;
    try {
      const access = await this.api.of(app.id);
      if (turn !== this.turn || this.busy()) return;
      this.access.set(access);
      if (access?.state === 'waiting') return;
      this.runtime.loadRuntime(app.id);
      await this.readUse(turn);
      if (this.mayManage()) this.cluster.set(await this.api.onCluster(app.clusterId));
    } catch {
      // The next look says it, or finds it back.
    } finally {
      this.looking = false;
    }
  }

  private async readUse(turn: number): Promise<void> {
    const app = this.app();
    if (!app || !this.access()) return;
    const use = await this.api.usedThisMonth(app.id).catch(() => null);
    if (turn === this.turn) this.use.set(use);
  }

  private async doing<T>(work: () => Promise<T>): Promise<T | null> {
    this.turn++;
    this.busy.set(true);
    this.refused.set(null);
    try {
      return await work();
    } catch (error) {
      if (refusedForNoWorker(error)) this.needsControlServer.set(true);
      else this.refused.set(refusal(error));
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  private show(access: ModelAccessDto | null): void {
    // What a change answers does not carry the count of the month.
    const before = this.access();
    this.access.set(
      access && {
        ...access,
        usedThisMonth: access.usedThisMonth ?? before?.usedThisMonth ?? null,
        monthEndsAt: access.monthEndsAt ?? before?.monthEndsAt ?? null,
      },
    );
  }

  private fill(access: ModelAccessDto | null): void {
    this.show(access);
    this.chosen.set(access?.models ?? []);
    this.tokens.set(written(access?.tokensPerMonth));
    this.requests.set(written(access?.requestsPerMinute));
    this.names.set(this.namesOf(access));
  }

  private namesOf(access: ModelAccessDto | null) {
    const { address = '', key = '', model = '' } = access?.variables ?? {};
    return { address, key, model };
  }

  private namesChanged(): boolean {
    const now = this.names();
    const before = this.namesOf(this.access());
    return (['address', 'key', 'model'] as const).some((n) => now[n].trim() !== before[n]);
  }

  private asked(): GiveModelsDto {
    const variables = Object.fromEntries(
      Object.entries(this.names())
        .map(([of, name]) => [of, name.trim()])
        .filter(([, name]) => name),
    );
    return {
      models: [...this.chosen()],
      tokensPerMonth: this.tokensLimit() ?? null,
      requestsPerMinute: this.requestsLimit() ?? null,
      ...(this.namesChanged() && Object.keys(variables).length && { variables }),
      ...(this.onControlServer() && { allowOnControlServer: true }),
    };
  }
}
