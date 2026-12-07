import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';

/**
 * The map of a signed-in guest who has deployed nothing yet: what will appear
 * here, sketched, and the two ways to put something on it.
 */
@Component({
  selector: 'app-topology-empty-space',
  imports: [RouterLink, FlPanel, FlButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fl-panel data-testid="topology-empty-space">
      <div class="grid items-center gap-6 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div class="flex flex-col gap-3">
          <h2 class="m-0 text-fl-section-title text-fl-ink">
            Your map starts with your first deploy
          </h2>
          <p class="m-0 text-fl-body-sm text-fl-ink-secondary">
            Each application you deploy appears here with what it connects to: its database, the
            services it calls, the address it answers on. Select one to see its health, its logs and
            the path a request takes to reach it.
          </p>
          <div class="flex flex-wrap gap-2">
            <a flButton="primary" routerLink="/apps/catalog">Open the catalog</a>
            <a flButton routerLink="/apps/deploy/new">Deploy a repository</a>
          </div>
        </div>
        <svg
          class="w-full text-fl-ink-muted"
          viewBox="0 0 352 208"
          role="img"
          aria-label="Sketch of a map: an address leads to an application, which uses a database and a cache"
        >
          <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4">
            <rect x="126" y="8" width="100" height="32" rx="16" />
            <rect x="106" y="84" width="140" height="44" rx="8" />
            <rect x="20" y="160" width="128" height="40" rx="8" />
            <rect x="204" y="160" width="128" height="40" rx="8" />
            <path d="M176 40v44M150 128l-46 32M202 128l46 32" />
          </g>
          <g fill="currentColor" font-size="12" text-anchor="middle">
            <text x="176" y="28">your address</text>
            <text x="176" y="111" font-weight="600">your application</text>
            <text x="84" y="184">its database</text>
            <text x="268" y="184">its cache</text>
          </g>
        </svg>
      </div>
    </fl-panel>
  `,
})
export class TopologyEmptySpaceComponent {}
