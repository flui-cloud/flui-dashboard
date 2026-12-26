import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { FlAlert } from '../../ui/patterns/alert';
import {
  SANDBOX_LEVEL_LABEL,
  SandboxLevel,
  SandboxService,
} from '../../core/services/sandbox.service';

@Component({
  selector: 'app-sandbox-level-notice',
  imports: [FlAlert],
  template: `
    @if (visible()) {
      <fl-alert tone="info" role="note" [title]="label()">{{ why() }}</fl-alert>
    }
  `,
})
export class SandboxLevelNoticeComponent {
  readonly area = input.required<string>();

  private readonly sandbox = inject(SandboxService);
  private readonly router = inject(Router);

  protected readonly level = computed<SandboxLevel>(() => this.sandbox.levelOf(this.area()));
  protected readonly visible = computed(
    () =>
      this.level() !== 'full' &&
      this.level() !== 'not-in-trial' &&
      this.sandbox.notInTrialAt(this.router.url) !== this.area(),
  );
  protected readonly label = computed(() =>
    this.sandbox.visitor() && this.level() === 'closed'
      ? 'Not part of this demo'
      : SANDBOX_LEVEL_LABEL[this.level()],
  );
  protected readonly why = computed(() => this.sandbox.whyFor(this.area()));
}
