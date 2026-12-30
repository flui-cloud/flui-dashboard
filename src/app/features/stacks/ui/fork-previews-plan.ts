import { Component, computed, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlStatus } from '../../../ui/primitives/status';
import type { ForksPlan } from '../data/previews.service';
import { Said } from './said';
import { WorkflowChanges } from './workflow-changes';

/** The danger is in view. What Flui keeps from it, and what it does not, is there for who decides. */
@Component({
  selector: 'app-fork-previews-plan',
  imports: [FlAlert, FlDetails, FlPanel, FlStatus, Said, WorkflowChanges],
  template: `
    @if (plan().blocked.length) {
      <fl-alert tone="error" title="It cannot be allowed like this" data-testid="forks-blocked">
        @for (blocked of plan().blocked; track $index) {
          <app-said [text]="blocked.message" />
        }
      </fl-alert>
    }
    <fl-alert
      tone="warning"
      [title]="'Anybody who opens a pull request runs their own code on ' + place()"
      data-testid="forks-danger"
    >
      Whoever gets out of an instance reaches everything on {{ place() }}, keys included.
      <fl-details
        label="What Flui does not protect from"
        about="there"
        [items]="plan().doesNotProtect"
        data-testid="forks-exposes"
      />
    </fl-alert>
    <fl-panel [title]="'On ' + place()">
      @if (!plan().clusterName) {
        <fl-status class="fl-status--wrap" tone="warning" label="Flui could not look at it" />
      } @else if (found().length) {
        <ul class="flex flex-col gap-1.5 text-fl-body" data-testid="forks-found">
          @for (one of found(); track $index) {
            <li><app-said [text]="one" /></li>
          }
        </ul>
      } @else {
        <fl-status
          class="fl-status--wrap"
          tone="success"
          label="No other application or key for domains seen"
        />
      }
      <fl-details
        label="What Flui sees to"
        about="for these pull requests"
        [items]="plan().protects"
        data-testid="forks-protects"
      />
      @if (moved(); as text) {
        <app-said class="text-fl-body" [text]="text" data-testid="forks-moved" />
      }
    </fl-panel>
    @if (plan().needs?.length) {
      <fl-panel title="To do for it to work">
        <ul class="flex flex-col gap-1.5 text-fl-body" data-testid="forks-needs">
          @for (one of plan().needs; track $index) {
            <li><app-said [text]="one" /></li>
          }
        </ul>
      </fl-panel>
    }
    @if (plan().adds.length) {
      <app-workflow-changes title="Added to the repositories" [changes]="plan().adds" />
    }
  `,
  host: { class: 'fl-stack' },
})
export class ForkPreviewsPlan {
  readonly plan = input.required<ForksPlan>();
  /** They run on another cluster until now: what becomes of those there comes last, and is not of this one. */
  readonly moves = input(false);
  protected readonly found = computed(() =>
    this.moves() ? this.plan().found.slice(0, -1) : this.plan().found,
  );
  protected readonly moved = computed(() => (this.moves() ? this.plan().found.at(-1) : undefined));
  protected readonly place = computed(() => this.plan().clusterName ?? 'that cluster');
}
