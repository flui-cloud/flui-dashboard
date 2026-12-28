import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { defaultsText } from '../data/instance-defaults';
import { StackPageStore } from '../data/stack-page.store';
import type { StackDetail } from '../data/stacks.service';
import { InstanceDefaultsDialog } from './instance-defaults-dialog';
import { ListedNetwork } from './listed-network';

/** What the temporary instances of a stack start from, those of its pull requests too. */
@Component({
  selector: 'app-instance-defaults-panel',
  imports: [FlButton, FlPanel, ListedNetwork],
  template: `
    <fl-panel title="New instances start with">
      @if (mayChange()) {
        <button
          panelActions
          flButton
          size="sm"
          type="button"
          (click)="change()"
          data-testid="change-defaults"
        >
          Change
        </button>
      }
      <dl class="flex flex-col gap-1.5 text-fl-body" data-testid="instance-defaults">
        @for (line of lines(); track line.label) {
          <div class="flex flex-wrap justify-between gap-x-4">
            <dt>{{ line.label }}</dt>
            <dd class="text-fl-ink-muted">{{ line.value }}</dd>
          </div>
        } @empty {
          <div class="text-fl-ink-muted">What Flui gives to any instance.</div>
        }
      </dl>
      @if (stack().instanceDefaults?.network; as network) {
        <app-listed-network class="mt-3 block" [network]="network" />
      }
    </fl-panel>
  `,
})
export class InstanceDefaultsPanel {
  private readonly store = inject(StackPageStore);
  private readonly dialog = inject(Dialog);
  private readonly masked = inject(MaskModeService).enabled;
  readonly stack = input.required<StackDetail>();

  protected readonly lines = computed(() => defaultsText(this.stack().instanceDefaults));
  /** Hidden addresses are stand-ins: saving would write those. */
  protected readonly mayChange = computed(() => this.store.mayChange() && !this.masked());

  protected change(): void {
    this.dialog.open(InstanceDefaultsDialog, {
      data: this.store,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      autoFocus: 'dialog',
    });
  }
}
