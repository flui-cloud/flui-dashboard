import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SandboxService } from '../../../core/services/sandbox.service';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { CatalogService } from '../../service/catalog.service';
import { CatalogIconComponent } from '../catalog/catalog-icon.component';
import { starterPitch, startersOf } from './trial-home';

/** Before a guest's first deploy: the ways to make it, and the catalog's apps that start fastest. */
@Component({
  selector: 'app-trial-first-steps',
  imports: [RouterLink, FlPanel, FlButton, CatalogIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fl-stack' },
  template: `
    <fl-panel title="Deploy your first application" data-testid="guest-first-deploy">
      <div class="flex flex-col gap-4">
        <p class="m-0 text-fl-body-sm text-fl-ink-muted">
          Your trial starts with your first deploy. Pick the way that suits you.
        </p>
        <ol class="m-0 flex list-decimal flex-col gap-3 pl-5">
          <li>
            <span class="font-semibold">From the catalog.</span>
            Choose an application and install it into your space.
            <a class="fl-link" routerLink="/apps/catalog">Open the catalog</a>
          </li>
          <li>
            <span class="font-semibold">From a repository of yours.</span>
            Connect GitHub, choose a repository and deploy it; Flui builds it here.
            <a class="fl-link" routerLink="/apps/deploy/new">Deploy a repository</a>
          </li>
          <li>
            <span class="font-semibold">From the command line or an agent.</span>
            Create an agent key and follow its instructions, or use
            <code class="fl-mono">flui deploy</code>.
            <a class="fl-link" routerLink="/settings" [queryParams]="{ tab: 'agent-keys' }"
              >Agent keys</a
            >
            ·
            <a class="fl-link" [href]="cliDocsUrl" target="_blank" rel="noopener"
              >How flui deploy works</a
            >
          </li>
        </ol>
      </div>
    </fl-panel>

    @if (starters().length > 0) {
      <fl-panel title="Good to start with" [count]="starters().length" data-testid="trial-starters">
        <a panelActions flButton="ghost" size="sm" routerLink="/apps/catalog">The whole catalog</a>
        <div [class]="starterGrid()">
          @for (s of starters(); track s.slug) {
            <a
              class="flex items-start gap-3 rounded-fl-md border border-fl-border p-3 no-underline hover:bg-fl-surface-hover"
              [routerLink]="['/apps/catalog', s.slug]"
            >
              <app-catalog-icon [slug]="s.slug" [name]="s.name" [iconUrl]="s.iconUrl" />
              <span class="flex min-w-0 flex-col gap-1">
                <span class="text-fl-body-sm font-semibold text-fl-ink">{{ s.name }}</span>
                <span class="line-clamp-2 text-fl-caption text-fl-ink-muted">{{ pitchOf(s) }}</span>
              </span>
            </a>
          }
        </div>
      </fl-panel>
    }
  `,
})
export class TrialFirstStepsComponent implements OnInit {
  private readonly sandbox = inject(SandboxService);
  private readonly catalog = inject(CatalogService);

  protected readonly cliDocsUrl = 'https://docs.flui.cloud/cli/deploy/';
  protected readonly pitchOf = starterPitch;
  protected readonly starters = computed(() =>
    startersOf(this.catalog.catalog(), [...this.sandbox.catalogExcluded()]),
  );
  protected readonly starterGrid = computed(() =>
    this.starters().length > 1 ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : 'grid grid-cols-1 gap-3',
  );

  ngOnInit(): void {
    void this.catalog.loadCatalog();
  }
}
