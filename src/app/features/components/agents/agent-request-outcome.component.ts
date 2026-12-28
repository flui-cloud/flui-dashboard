import { Component, computed, input, output } from '@angular/core';
import {
  AgentProposal,
  COMMAND_STATUS,
  outcomeOf,
  subjectOf,
} from '../../model/agent-cycle.models';
import { formatTimeSince } from '../../model/dns.models';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';

/** A request that was answered: what the answer was, and what Flui did about it. */
@Component({
  selector: 'app-agent-request-outcome',
  imports: [FlButton, FlStatus],
  host: { class: 'block' },
  template: `
    <article class="flex flex-col gap-2 px-4 py-3" data-testid="answered">
      <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 class="m-0 min-w-0 text-fl-body-sm font-semibold text-fl-ink">{{ sentence() }}</h3>
        <fl-status [tone]="outcome().tone" [label]="outcome().label" data-testid="outcome" />
      </div>
      <p class="m-0 text-fl-caption text-fl-ink-muted">
        @if (subject()) {
          <span class="fl-mono">{{ subject() }}</span> ·
        }
        {{ when() }}
      </p>
      @if (outcome().detail) {
        <p class="m-0 text-fl-body-sm text-fl-ink-secondary" data-testid="outcome-detail">
          {{ outcome().detail }}
        </p>
      }
      @if (uncertain()) {
        <p class="m-0 text-fl-body-sm text-fl-ink-secondary">
          Flui does not send it again until this is settled. Look at the resource, then say what you
          found.
        </p>
        <div class="fl-row">
          <button
            flButton="primary"
            size="sm"
            type="button"
            [disabled]="busy()"
            (click)="check.emit(proposal().id)"
            data-testid="check-again"
          >
            Check again
          </button>
          <button
            flButton
            size="sm"
            type="button"
            [disabled]="busy()"
            (click)="settle.emit({ id: proposal().id, happened: true })"
            data-testid="it-happened"
          >
            It went through
          </button>
          <button
            flButton
            size="sm"
            type="button"
            [disabled]="busy()"
            (click)="settle.emit({ id: proposal().id, happened: false })"
            data-testid="it-did-not"
          >
            It did not
          </button>
        </div>
      }
    </article>
  `,
})
export class AgentRequestOutcomeComponent {
  readonly proposal = input.required<AgentProposal>();
  readonly busy = input(false);

  readonly check = output<string>();
  readonly settle = output<{ id: string; happened: boolean }>();

  protected readonly outcome = computed(() => outcomeOf(this.proposal()));
  protected readonly subject = computed(() => subjectOf(this.proposal()));
  protected readonly uncertain = computed(
    () => this.proposal().command?.status === COMMAND_STATUS.UNCERTAIN,
  );

  protected readonly sentence = computed(() => {
    const sentence = this.proposal().sentence.trim() || 'A request with no sentence';
    return sentence.charAt(0).toUpperCase() + sentence.slice(1);
  });

  protected readonly when = computed(() => {
    const { decidedAt, createdAt } = this.proposal();
    return decidedAt
      ? `Answered ${formatTimeSince(decidedAt).toLowerCase()}`
      : `Asked ${formatTimeSince(createdAt).toLowerCase()}`;
  });
}
