import { provideIcons } from '@ng-icons/core';
import { lucideLock } from '@ng-icons/lucide';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SandboxService } from '../../../core/services/sandbox.service';
import { INSTALL_FLUI_URL } from '../../../core/utils/install-flui';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';

/**
 * What a demo guest finds in place of a section that runs the installation
 * itself, and a visitor in place of one with no example data: said plainly, with the reason and the way to have it,
 * rather than an empty page or an error.
 */
@Component({
  selector: 'app-not-in-trial',
  imports: [FlEmptyState, FlButton, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideIcons({ lucideLock })],
  template: `
    <div class="mx-auto max-w-2xl py-10" data-testid="not-in-trial">
      <fl-empty-state icon="lucideLock" [title]="title()" [body]="why()">
        <a
          flButton="primary"
          [href]="installUrl"
          target="_blank"
          rel="noopener"
          data-testid="not-in-trial-install"
          >Install Flui</a
        >
        @if (!sandbox.visitor()) {
          <a flButton="ghost" routerLink="/space" data-testid="not-in-trial-space"
            >Go to your space</a
          >
        }
      </fl-empty-state>
    </div>
  `,
})
export class NotInTrialComponent {
  readonly area = input.required<string>();

  protected readonly sandbox = inject(SandboxService);
  protected readonly installUrl = INSTALL_FLUI_URL;

  protected readonly title = computed(() => {
    const name = this.sandbox.areaName(this.area());
    const where = this.sandbox.visitor()
      ? 'not part of this demo'
      : 'not available in the free trial';
    return name ? `${name}: ${where}` : `${where.charAt(0).toUpperCase()}${where.slice(1)}`;
  });
  protected readonly why = computed(() =>
    `${this.sandbox.whyFor(this.area())} On your own server, Flui gives you all of it: it is free and open source.`.trim(),
  );
}
