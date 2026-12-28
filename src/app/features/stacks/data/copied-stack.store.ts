import { Injectable, computed, inject, signal } from '@angular/core';
import { ClusterStatus } from '../../model/cluster.models';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { StackAccess } from './stack-access';
import { isGone, stackErrorText } from './stack-errors';
import { StackDetail, StacksService } from './stacks.service';

/** The stack a copy is made of, with the places the copy can go to. */
@Injectable()
export class CopiedStackStore {
  private readonly stacks = inject(StacksService);
  private readonly access = inject(StackAccess);
  private readonly clusterList = inject(ClusterService);
  private readonly apps = inject(ApplicationService);

  readonly stack = signal<StackDetail | null>(null);
  readonly state = signal<'loading' | 'ready' | 'missing' | 'error'>('loading');
  readonly errorText = signal<string | null>(null);
  readonly clusters = computed(() =>
    this.clusterList.clusters().filter((c) => c.status === ClusterStatus.ACTIVE),
  );
  readonly mayCopy = computed(() => {
    const stack = this.stack();
    return !!stack && this.access.mayCopyThis(stack);
  });

  /** Components installed from the catalog have the version the catalog gives them. */
  readonly versioned = computed(
    () =>
      this.stack()
        ?.components.filter((c) => !c.catalogInstallId && c.applications.length)
        .map((c) => c.name) ?? [],
  );

  async open(id: string, projectId: string | null): Promise<StackDetail | null> {
    this.state.set('loading');
    try {
      const [stack] = await Promise.all([
        this.stacks.read(id, projectId),
        this.clusterList.loadClusters().catch(() => undefined),
        this.apps.loadApplications().catch(() => undefined),
      ]);
      this.stack.set(stack);
      this.state.set('ready');
      return stack;
    } catch (error) {
      this.errorText.set(stackErrorText(error, { doing: 'read' }));
      this.state.set(isGone(error) ? 'missing' : 'error');
      return null;
    }
  }
}
