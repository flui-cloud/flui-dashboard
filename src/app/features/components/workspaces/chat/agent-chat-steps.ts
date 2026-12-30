import { Component, computed, input, signal } from '@angular/core';
import { FlIcon } from '../../../../ui/primitives/icon';
import { Step, StepKind } from '../../../model/agent-chat.models';
import { WORKSPACE_ICONS } from '../workspace-icons';

export const STEP_ICONS: Record<StepKind, string> = {
  command: 'lucideSquareTerminal',
  edit: 'lucideFilePen',
  read: 'lucideEye',
  web: 'lucideGlobe',
  agent: 'lucideBot',
  plan: 'lucideListChecks',
  tool: 'lucideWrench',
};
/** More than these in a row are one line until somebody opens it. */
const SHOWN = 3;

/** What the agent did, one line each; what came of it is a tap away. */
@Component({
  selector: 'app-agent-chat-steps',
  imports: [FlIcon],
  providers: [WORKSPACE_ICONS],
  host: { class: 'fl-chat__steps' },
  template: `
    @if (steps().length > most) {
      <button
        type="button"
        class="fl-chat__step"
        [attr.aria-expanded]="all()"
        (click)="all.set(!all())"
        data-testid="all-steps"
      >
        <fl-icon name="lucideListChecks" [size]="18" />
        <span class="fl-chat__step-title">{{ steps().length }} steps</span>
        @if (failed(); as many) {
          <span class="fl-chat__step-bad">{{ many }} failed</span>
        }
        <fl-icon [name]="all() ? 'lucideChevronDown' : 'lucideChevronRight'" [size]="16" />
      </button>
    }
    @for (step of shown(); track step.id) {
      <button
        type="button"
        class="fl-chat__step"
        [disabled]="!step.detail && !step.output"
        [attr.aria-expanded]="step.detail || step.output ? opened().has(step.id) : null"
        (click)="flip(step.id)"
        data-testid="step"
        [attr.data-state]="step.state"
      >
        <fl-icon [name]="icons[step.what]" [size]="18" />
        <span class="fl-chat__step-title">{{ step.title }}</span>
        @if (step.state === 'running') {
          <fl-icon class="is-turning" name="lucideLoaderCircle" [size]="16" />
          <span class="sr-only">Under way</span>
        } @else if (step.state === 'failed') {
          <fl-icon class="fl-chat__step-bad" name="lucideX" [size]="16" />
          <span class="sr-only">Failed</span>
        }
      </button>
      @if (opened().has(step.id)) {
        <div class="fl-chat__inside" data-testid="inside">
          @if (step.detail) {
            <pre>{{ step.detail }}</pre>
          }
          @if (step.output) {
            <pre class="fl-chat__output">{{ step.output }}</pre>
          }
        </div>
      }
    }
  `,
})
export class AgentChatSteps {
  readonly steps = input.required<readonly Step[]>();

  protected readonly most = SHOWN;
  protected readonly icons = STEP_ICONS;
  protected readonly all = signal(false);
  protected readonly opened = signal<ReadonlySet<string>>(new Set());
  protected readonly failed = computed(
    () => this.steps().filter((step) => step.state === 'failed').length,
  );
  protected readonly shown = computed(() => {
    const steps = this.steps();
    if (this.all() || steps.length <= SHOWN) return steps;
    return steps.filter((step, at) => step.state === 'running' || at === steps.length - 1);
  });

  protected flip(id: string): void {
    this.opened.update((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
}
