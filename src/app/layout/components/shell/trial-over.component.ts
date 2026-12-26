import { provideIcons } from '@ng-icons/core';
import { lucideHourglass } from '@ng-icons/lucide';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { INSTALL_FLUI_URL } from '../../../core/utils/install-flui';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';

/** After the end and its grace period, if any: the space and its applications are being deleted. */
@Component({
  selector: 'app-trial-over',
  imports: [FlEmptyState, FlButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideIcons({ lucideHourglass })],
  template: `
    <div class="mx-auto max-w-2xl py-10" data-testid="trial-over">
      <fl-empty-state
        icon="lucideHourglass"
        title="Your trial has ended"
        body="Your applications have stopped, and they are being deleted with their data and this account. To keep building, install Flui on your own server."
      >
        <a flButton="primary" [href]="installUrl" target="_blank" rel="noopener">Install Flui</a>
      </fl-empty-state>
    </div>
  `,
})
export class TrialOverComponent {
  protected readonly installUrl = INSTALL_FLUI_URL;
}
