import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AppConfigService } from '../../../core/services/app-config.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { INSTALL_FLUI_URL } from '../../../core/utils/install-flui';
import { FlKeyValue, FlKvItem } from '../../../ui/patterns/key-value';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { SpaceEstimate } from '../space/guest-costs.component';
import { cheapestOf } from '../space/guest-space';
import { atTheEnd } from './trial-home';
import { formatMoney } from '../../../shared/utils/money';

function day(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Beside a guest's home: their trial's dates, and what the same would cost on a server of their own. */
@Component({
  selector: 'app-trial-aside',
  imports: [RouterLink, FlKeyValue, FlKvItem, FlPanel, FlButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fl-stack' },
  template: `
    <fl-panel title="Your trial" data-testid="trial-panel">
      <a panelActions flButton="ghost" size="sm" routerLink="/space">Your space</a>
      @if (sandbox.trial(); as t) {
        <fl-key-value>
          <fl-kv-item key="Started">{{
            t.startedAt ? day(t.startedAt) : 'At your first deploy'
          }}</fl-kv-item>
          <fl-kv-item key="Ends">{{
            t.endsAt ? day(t.endsAt) : t.days + ' days after it starts'
          }}</fl-kv-item>
          <fl-kv-item key="Length">{{
            t.days + ' days' + (t.cohort === 'early' ? ', early access' : '')
          }}</fl-kv-item>
          <fl-kv-item key="At the end">{{ atTheEnd(t.graceDays) }}</fl-kv-item>
        </fl-key-value>
      } @else {
        <p class="m-0 text-fl-body-sm text-fl-ink-muted">
          Your applications stay while you use them.
        </p>
      }
    </fl-panel>

    <fl-panel title="On a server of your own" data-testid="guest-install">
      <div class="flex flex-col gap-3">
        @if (cheapest(); as c) {
          <div class="flex flex-col gap-1" data-testid="trial-cheapest">
            <span class="text-fl-caption text-fl-ink-muted">The same, with Flui, from</span>
            <span class="text-fl-metric text-fl-ink">{{ money(c.monthlyNet) }}</span>
            <span class="text-fl-caption text-fl-ink-muted"
              >a month on {{ providerName(c.provider) }} {{ c.serverType }}, excluding VAT</span
            >
          </div>
        }
        <p class="m-0 text-fl-body-sm text-fl-ink-muted">
          Flui is free and open source. Export what you build and deploy it on your own server.
        </p>
        <div class="flex flex-wrap gap-2">
          <a flButton="primary" [href]="installUrl" target="_blank" rel="noopener">Install Flui</a>
          <a flButton routerLink="/space/costs">Compare providers</a>
          <a flButton="ghost" routerLink="/space/export">Export</a>
        </div>
      </div>
    </fl-panel>
  `,
})
export class TrialAsideComponent {
  protected readonly money = formatMoney;
  protected readonly sandbox = inject(SandboxService);
  protected readonly installUrl = INSTALL_FLUI_URL;
  protected readonly day = day;
  protected readonly atTheEnd = atTheEnd;

  private readonly estimate = signal<SpaceEstimate | null>(null);
  protected readonly cheapest = computed(() => cheapestOf(this.estimate()?.options ?? []));

  constructor() {
    const base = `${inject(AppConfigService).apiBaseUrl}/api/v1`;
    inject(HttpClient)
      .get<SpaceEstimate | null>(`${base}/sandbox/space/estimate`)
      .pipe(catchError(() => of(null)))
      .subscribe((e) => this.estimate.set(e));
  }

  protected providerName(provider: string): string {
    return (
      { hetzner: 'Hetzner', scaleway: 'Scaleway', ovh: 'OVHcloud', contabo: 'Contabo' }[provider] ??
      provider
    );
  }
}
