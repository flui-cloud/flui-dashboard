import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { ProvidersService } from '../../service/providers.service';
import { NetworkLinkDetailComponent } from './network-link-detail.component';
import { NetworkLiveService } from './network-live.service';
import { NetworkMapComponent } from './network-map.component';
import { NetworkSpeedTestService } from './network-speed-test.service';
import { readLive } from './network-speed.logic';
import { NetworkPlace, NetworkSpeed, PastSample } from './network-speed.models';

@Component({
  selector: 'app-network-speed-page',
  imports: [
    FlAlert,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    FlStatus,
    NetworkLinkDetailComponent,
    NetworkMapComponent,
  ],
  providers: [NetworkLiveService, NetworkSpeedTestService],
  host: {
    class: 'block',
    '(document:visibilitychange)': 'seen()',
  },
  template: `
    <div class="fl-page fl-stack">
      <fl-page-header title="Network speed">
        <span headerMeta>How quickly your clusters and servers reach each other.</span>
        <div headerActions class="fl-segmented" role="group" aria-label="What to measure">
          <button
            type="button"
            data-testid="show-clusters"
            [attr.aria-pressed]="!servers()"
            (click)="showClusters()"
          >
            Clusters
          </button>
          <button
            type="button"
            data-testid="show-servers"
            [disabled]="clusters().length === 0"
            [attr.aria-pressed]="servers()"
            (click)="showServers(clusters()[0].id)"
          >
            Servers
          </button>
        </div>
      </fl-page-header>

      @if (servers() && clusters().length > 1) {
        <div class="fl-segmented self-start" role="group" aria-label="Cluster">
          @for (c of clusters(); track c.id) {
            <button
              type="button"
              [attr.aria-pressed]="cluster() === c.id"
              (click)="showServers(c.id)"
            >
              {{ c.name }}
            </button>
          }
        </div>
      }

      @if (failed()) {
        <fl-error-state title="Could not read the network" (retry)="load()" />
      } @else if (!data()) {
        <fl-loading-state [rows]="6" />
      } @else if (data()!.links.length === 0) {
        <fl-panel>
          <fl-empty-state [title]="alone().title" [body]="alone().body" />
        </fl-panel>
      } @else {
        <fl-panel
          [title]="servers() ? 'Between the servers of ' + clusterName() : 'Between your clusters'"
          [flush]="true"
        >
          <div panelActions class="fl-row">
            @switch (live.phase()) {
              @case ('live') {
                <fl-status tone="success" label="Live" data-testid="live" />
              }
              @case ('starting') {
                <fl-status tone="neutral" label="Starting…" />
              }
              @case ('paused') {
                <fl-status tone="neutral" label="Paused to save traffic" data-testid="paused" />
                @if (live.mayMeasure()) {
                  <button flButton size="sm" type="button" data-testid="resume" (click)="measure()">
                    Resume
                  </button>
                }
              }
              @case ('failed') {
                <fl-status tone="warning" label="Not measuring" />
                <button flButton size="sm" type="button" (click)="measure()">Try again</button>
              }
            }
          </div>
          <app-network-map
            [places]="places()"
            [links]="data()!.links"
            [times]="times()"
            [where]="where"
            [picked]="picked()"
            [moving]="live.phase() === 'live'"
            (pick)="picked.set($event)"
          />
        </fl-panel>
        @if (live.notMeasuring().length) {
          <fl-alert tone="warning" title="Some links are not measured">
            Flui could not start measuring from {{ live.notMeasuring().join(', ') }}.
          </fl-alert>
        }
        @if (data()!.left > 0) {
          <p class="m-0 text-fl-body-sm text-fl-ink-muted">
            Showing the first {{ data()!.places.length }}. {{ data()!.left }} more are not measured.
          </p>
        }
        @if (picked(); as id) {
          <app-network-link-detail
            [title]="pair()"
            [live]="live.samples()[id] ?? []"
            [past]="pastOf()[id] ?? []"
            [waiting]="live.phase() === 'starting' || live.phase() === 'live'"
            [test]="test()"
          />
        }
      }
    </div>
  `,
})
export class NetworkSpeedPageComponent implements OnInit, OnDestroy {
  protected readonly live = inject(NetworkLiveService);
  private readonly providers = inject(ProvidersService);
  private readonly tests = inject(NetworkSpeedTestService);

  protected readonly cluster = signal<string | null>(null);
  protected readonly servers = computed(() => this.cluster() !== null);
  protected readonly clusters = signal<NetworkPlace[]>([]);
  protected readonly data = signal<NetworkSpeed | null>(null);
  protected readonly failed = signal(false);
  protected readonly picked = signal<string | null>(null);
  private readonly past = signal<PastSample[]>([]);
  private asked = 0;

  protected readonly clusterName = computed(
    () => this.clusters().find((c) => c.id === this.cluster())?.name ?? '',
  );

  protected readonly alone = computed(() => {
    const cluster = this.clusters().find((c) => c.id === this.cluster());
    if (cluster && !cluster.running) {
      return {
        title: `${cluster.name} is not running`,
        body: 'Its servers are measured when it runs.',
      };
    }
    return cluster
      ? {
          title: 'This cluster has one server',
          body: 'Add a second one to see how quickly they reach each other.',
        }
      : {
          title: 'You have one cluster',
          body: 'Add a second one to see how far apart they are.',
        };
  });

  /** Servers carry the name of their cluster, which the page already says. */
  protected readonly places = computed(() => {
    const places = this.data()?.places ?? [];
    const cluster = `${this.clusterName()}-`;
    if (!this.servers()) return places;
    return places.map((p) =>
      p.name.startsWith(cluster) ? { ...p, name: p.name.slice(cluster.length) } : p,
    );
  });

  protected readonly pastOf = computed(() => {
    const byLink: Record<string, PastSample[]> = {};
    for (const sample of this.past()) {
      byLink[sample.link] ??= [];
      byLink[sample.link].push(sample);
    }
    return byLink;
  });

  protected readonly times = computed(() => {
    const samples = this.live.samples();
    const past = this.pastOf();
    return Object.fromEntries(
      (this.data()?.links ?? []).map(({ id }) => {
        const now = readLive(samples[id] ?? []);
        return [id, now ? now.ms : past[id]?.at(-1)?.ms];
      }),
    );
  });

  private readonly ends = computed(() => {
    const link = this.data()?.links.find((l) => l.id === this.picked());
    const find = (id?: string) => this.places().find((p) => p.id === id);
    return { from: find(link?.from), to: find(link?.to) };
  });

  protected readonly pair = computed(() => {
    const { from, to } = this.ends();
    return `${from?.name ?? ''} and ${to?.name ?? ''}`;
  });

  protected readonly test = computed(() => {
    const { from, to } = this.ends();
    const link = this.picked();
    if (!link || !from?.reachable || !to?.reachable || !this.live.mayMeasure()) return null;
    return { link, from: from.name, to: to.name };
  });

  protected readonly where = (place: NetworkPlace): string => {
    const provider = this.providers.getProviderDefinition(place.provider);
    const region = provider?.capabilities?.supportedRegions?.find((r) => r.id === place.region);
    const city = (region?.displayName || region?.name || place.region).split(',')[0];
    return `${city} · ${this.providers.nameOf(place.provider)}`;
  };

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.asked++;
    this.live.stop();
  }

  protected seen(): void {
    this.live.visibility(document.visibilityState === 'visible');
  }

  protected showClusters(): void {
    if (this.servers()) this.go(null);
  }

  protected showServers(id: string): void {
    if (this.cluster() !== id) this.go(id);
  }

  protected measure(): void {
    void this.live.start(this.cluster());
  }

  private go(cluster: string | null): void {
    this.cluster.set(cluster);
    void this.load();
  }

  protected async load(): Promise<void> {
    const asked = ++this.asked;
    const cluster = this.cluster();
    this.live.stop();
    this.failed.set(false);
    this.data.set(null);
    this.past.set([]);
    this.picked.set(null);
    try {
      const [data, past] = await Promise.all([
        this.live.read(cluster),
        this.live.history(cluster).catch(() => []),
      ]);
      if (asked !== this.asked) return;
      if (!cluster) this.clusters.set(data.places);
      this.past.set(past);
      this.data.set(data);
      this.picked.set(data.links[0]?.id ?? null);
      if (!data.links.length) return;
      if (this.live.mayMeasure()) void this.tests.show(cluster);
      await this.live.start(cluster, data.live);
    } catch {
      if (asked === this.asked) this.failed.set(true);
    }
  }
}
