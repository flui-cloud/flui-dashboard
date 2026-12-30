import { Component, computed, input } from '@angular/core';
import { Evidence, EvidenceFact } from '../../features/model/problem.models';

/** What proves a problem: a few facts, what was answered, the last lines it wrote. */
@Component({
  selector: 'app-problem-proof',
  host: { style: 'display: block' },
  template: `
    @if (detail(); as said) {
      <p class="fa-card__text">{{ said }}</p>
    }
    @if (facts().length) {
      <ul class="fa-list fa-problem__facts" data-testid="facts">
        @for (fact of facts(); track fact.label) {
          <li class="fa-line">
            <span class="fa-line__text">{{ fact.label }}</span>
            <span class="fa-line__value">{{ fact.value }}</span>
          </li>
        }
      </ul>
    }
    @if (evidence()?.message; as message) {
      <p class="fa-quote fa-quote--said" data-testid="message">{{ message }}</p>
    }
    @if (evidence()?.lines; as lines) {
      <pre
        class="fa-quote"
        tabindex="0"
        role="region"
        aria-label="Last lines of the logs"
        data-testid="lines"
        >{{ lines }}</pre>
    }
  `,
})
export class PhoneProblemProof {
  readonly evidence = input<Evidence | null | undefined>(null);
  readonly detail = input<string | null | undefined>(null);
  readonly more = input<readonly EvidenceFact[]>([]);

  protected readonly facts = computed(() => [...(this.evidence()?.facts ?? []), ...this.more()]);
}
