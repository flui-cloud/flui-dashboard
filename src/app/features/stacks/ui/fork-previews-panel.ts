import { Component, computed, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { ClusterService } from '../../service/cluster.service';
import { ActingName } from '../data/acting-name';
import { forkClusters } from '../data/fork-clusters';
import { moment } from '../data/instance-view';
import { PreviewsStore } from '../data/previews.store';
import { forkPreviewsLink, stackQuery } from '../data/stack-links';
import { PreviewRequestDialogs } from './preview-request-dialog';

/** Whether code of other repositories runs for this stack, and who said so. */
@Component({
  selector: 'app-fork-previews-panel',
  imports: [FlButton, FlPanel, RouterLink],
  template: `
    <fl-panel title="Pull requests from forks">
      <span panelActions class="flex flex-wrap gap-2">
        @if (store.mayAllowForks() && (forks() || !missing())) {
          <a
            flButton
            size="sm"
            [routerLink]="link()"
            [queryParams]="query()"
            data-testid="allow-forks"
            >{{ forks() ? 'Change' : 'Allow them' }}</a
          >
        }
        @if (forks() && store.mayChange()) {
          <button
            flButton
            size="sm"
            type="button"
            (click)="dialogs.stopForks(store)"
            data-testid="stop-forks"
          >
            Stop
          </button>
        }
      </span>
      <div class="flex flex-col gap-1.5 text-fl-body" data-testid="fork-previews">
        @if (forks(); as on) {
          <p>New ones run on {{ cluster() }} only, for 24 hours at most.</p>
          <p class="text-fl-body-sm text-fl-ink-muted">
            Allowed by {{ who() }} on {{ when(on.at) }}. What Flui does for them is done in that
            name. The switches above count for them too.
          </p>
        } @else {
          <p>Off. None is built or run: whoever opens one would run code of their own here.</p>
          @if (!store.isAdmin()) {
            <p class="text-fl-body-sm text-fl-ink-muted" data-testid="forks-need-admin">
              Only an administrator of Flui can allow them.
            </p>
          } @else if (missing(); as reason) {
            <p class="text-fl-body-sm text-fl-ink-muted" data-testid="forks-missing">
              {{ reason }}
            </p>
          }
        }
      </div>
    </fl-panel>
  `,
})
export class ForkPreviewsPanel {
  protected readonly store = inject(PreviewsStore);
  protected readonly dialogs = inject(PreviewRequestDialogs);
  private readonly clusters = inject(ClusterService).clusters;
  private readonly acts = inject(ActingName);

  protected readonly forks = computed(() => this.store.now()?.forks ?? null);
  protected readonly cluster = computed(
    () =>
      this.clusters().find(({ id }) => id === this.forks()?.clusterId)?.name ??
      'a cluster you may not see',
  );
  protected readonly who = computed(() => this.acts.who(this.forks()!.by));
  /** What has to be there before an administrator can decide. */
  protected readonly missing = computed(() => {
    if (!this.store.repositories().length) return 'Set up previews for a component first.';
    const known = this.clusters();
    return known.length && !forkClusters(known, this.store.stack()?.clusterId).length
      ? 'They need another cluster, and there is none: they never run on the cluster of the stack, nor on the one Flui runs on.'
      : null;
  });
  protected readonly when = moment;
  protected readonly link = computed(() => forkPreviewsLink(this.store.stack()?.id ?? ''));
  protected readonly query = computed(() => stackQuery(this.store.stack()?.projectId));

  constructor() {
    effect(() => {
      const by = this.forks()?.by;
      if (by && !this.acts.isMe(by)) this.acts.look();
    });
  }
}
