import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { AppConfigService } from '../../../core/services/app-config.service';
import { INSTALL_FLUI_URL } from '../../../core/utils/install-flui';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlMetric, FlMetricStrip } from '../../../ui/patterns/metric-strip';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { cheapestOf } from './guest-space';
import { formatMoney } from '../../../shared/utils/money';

export interface SpaceEstimate {
  needs: {
    cores: number;
    memoryGb: number;
    apps: { cores: number; memoryGb: number };
    flui: { cores: number; memoryGb: number };
  };
  options: Array<{
    provider: string;
    priced: boolean;
    source: 'catalogue' | 'list' | null;
    pricingUrl: string | null;
    serverType: string | null;
    cores: number | null;
    memoryGb: number | null;
    diskGb: number | null;
    location: string | null;
    monthlyNet: number | null;
  }>;
}

const PROVIDERS: Record<string, string> = {
  hetzner: 'Hetzner Cloud',
  scaleway: 'Scaleway',
  ovh: 'OVHcloud',
  contabo: 'Contabo',
};

const euro = (n: number): string => formatMoney(n, 'EUR');

/** What a demo guest's applications would cost on a Flui of their own. */
@Component({
  selector: 'app-guest-costs',
  imports: [
    FlPageHeader,
    FlMetricStrip,
    FlMetric,
    FlPanel,
    FlTable,
    FlAlert,
    FlButton,
    FlEmptyState,
    FlLoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fl-page">
      <fl-page-header title="What it would cost you" [breadcrumb]="crumbs">
        <span headerMeta
          >The same applications on a server of your own, at list prices excluding VAT</span
        >
        <a headerActions flButton="primary" [href]="installUrl" target="_blank" rel="noopener"
          >Install Flui</a
        >
      </fl-page-header>
      @if (estimate(); as e) {
        <fl-metric-strip aria-label="Estimate" data-testid="costs-summary">
          <fl-metric
            label="Your applications ask for"
            [value]="e.needs.apps.cores + ' cores'"
            [caption]="e.needs.apps.memoryGb + ' GB of memory'"
          />
          <fl-metric
            label="With Flui itself"
            [value]="e.needs.cores + ' vCPU · ' + e.needs.memoryGb + ' GB'"
            [caption]="
              'Flui needs ' +
              e.needs.flui.cores +
              ' vCPU and ' +
              e.needs.flui.memoryGb +
              ' GB on its first server'
            "
          />
          <fl-metric
            label="From"
            [value]="cheapest() ? euro(cheapest()!.monthlyNet!) + ' / month' : '—'"
            [caption]="
              cheapest()
                ? label(cheapest()!.provider) + ' ' + cheapest()!.serverType
                : 'No price could be read'
            "
          />
        </fl-metric-strip>
        <fl-panel title="Where it could run" [count]="e.options.length" data-testid="costs-options">
          <div class="fl-table-wrap">
            <table flTable>
              <thead>
                <tr>
                  <th scope="col">Provider</th>
                  <th scope="col">Server</th>
                  <th scope="col">Region</th>
                  <th scope="col" class="is-num">vCPU</th>
                  <th scope="col" class="is-num">Memory</th>
                  <th scope="col" class="is-num">Disk</th>
                  <th scope="col" class="is-num">Per month</th>
                  <th scope="col"><span class="sr-only">Provider prices</span></th>
                </tr>
              </thead>
              <tbody>
                @for (o of e.options; track o.provider) {
                  <tr>
                    <td>{{ label(o.provider) }}</td>
                    @if (o.serverType) {
                      <td>
                        <span class="fl-mono">{{ o.serverType }}</span>
                      </td>
                      <td>
                        @if (o.location) {
                          <span class="fl-mono">{{ o.location }}</span>
                        } @else {
                          <span class="text-fl-ink-muted">Any</span>
                        }
                      </td>
                      <td class="is-num">{{ o.cores }}</td>
                      <td class="is-num">{{ o.memoryGb }} GB</td>
                      <td class="is-num">{{ o.diskGb ? o.diskGb + ' GB' : '—' }}</td>
                      <td class="is-num" [attr.data-source]="o.source">
                        {{ euro(o.monthlyNet!) }}
                        @if (o.source === 'list') {
                          <span class="block text-fl-caption text-fl-ink-muted">price list</span>
                        }
                      </td>
                    } @else {
                      <td colspan="6" class="text-fl-ink-muted">
                        {{
                          o.priced
                            ? 'No server of this size on offer'
                            : 'Prices cannot be read from this installation'
                        }}
                      </td>
                    }
                    <td class="is-num">
                      @if (o.pricingUrl) {
                        <a class="fl-link" [href]="o.pricingUrl" target="_blank" rel="noopener"
                          >Prices</a
                        >
                      }
                    </td>
                  </tr>
                }
                <tr>
                  <td>A server you already have</td>
                  <td colspan="5" class="text-fl-ink-muted">
                    Any Linux machine with {{ e.needs.cores }} vCPU and {{ e.needs.memoryGb }} GB of
                    memory
                  </td>
                  <td class="is-num">—</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </fl-panel>
        <fl-alert tone="info" title="Flui itself costs nothing">
          It is open source. You pay only the provider, for the servers Flui runs on. Prices are
          read from each provider's catalogue as you open this page;
          @if (hasList()) {
            a price list is the one Flui keeps for a provider whose catalogue it does not read;
          }
          the provider's own page has the last word.
        </fl-alert>
      } @else if (failed()) {
        <fl-empty-state title="The estimate could not be made" body="Try again in a moment." />
      } @else {
        <fl-loading-state />
      }
    </div>
  `,
})
export class GuestCostsComponent {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).apiBaseUrl}/api/v1`;
  protected readonly installUrl = INSTALL_FLUI_URL;
  protected readonly crumbs = [
    { label: 'Your space', link: '/space' },
    { label: 'What it would cost you' },
  ];
  protected readonly euro = euro;
  protected readonly estimate = signal<SpaceEstimate | null>(null);
  protected readonly failed = signal(false);
  protected readonly hasList = computed(() =>
    (this.estimate()?.options ?? []).some((o) => o.source === 'list'),
  );
  protected readonly cheapest = computed(() => cheapestOf(this.estimate()?.options ?? []));

  constructor() {
    this.http
      .get<SpaceEstimate | null>(`${this.base}/sandbox/space/estimate`)
      .pipe(catchError(() => of(null)))
      .subscribe((e) => (e ? this.estimate.set(e) : this.failed.set(true)));
  }

  protected label(provider: string): string {
    return PROVIDERS[provider] ?? provider;
  }
}
