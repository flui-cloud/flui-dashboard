import { Component, computed, input, signal } from '@angular/core';
import { AgentRequestCardComponent } from '../../features/components/agents/agent-request-card.component';
import { PHONE_ICONS } from './icons';

/** One request: what would happen, and the answer under the thumb. */
@Component({
  selector: 'app-approval-card',
  providers: [PHONE_ICONS],
  host: { class: 'fa-card', 'data-testid': 'request' },
  template: `
    <span class="fa-card__label" [class.fa-warn]="risky()">{{ where() }}</span>
    <h2 class="fa-card__title" [class.fa-card__title--big]="first()" data-testid="request-sentence">
      {{ view().what }}
    </h2>
    @if (view().place?.from; as from) {
      <p class="fa-card__text fa-ink" data-testid="request-from">From {{ from }}</p>
    }
    @if (view().how; as how) {
      <p class="fa-card__text fa-ink" data-testid="request-how">{{ how }}</p>
    }
    @if (view().choices.length) {
      <dl class="fa-facts" data-testid="request-choices">
        @for (choice of view().choices; track $index) {
          <div>
            <dt>{{ choice.of }}</dt>
            <dd>{{ choice.says }}</dd>
          </div>
        }
      </dl>
    }
    <p class="fa-card__text" data-testid="request-why">{{ why() }}</p>
    @if (declared()) {
      @for (line of view().lines; track $index) {
        <p
          class="fa-card__text"
          [class.fa-warn]="line.risk"
          [attr.data-testid]="line.risk ? 'request-risk' : 'request-line'"
        >
          {{ line.says }}
        </p>
      }
    }
    @if (pricing()) {
      <p class="fa-card__text" data-testid="price">Reading what it costs</p>
    } @else if (priceError()) {
      <p class="fa-card__text fa-warn" data-testid="price">What it costs could not be read.</p>
    } @else if (cost(); as money) {
      <p class="fa-card__text fa-ink" data-testid="price">
        Cost <b>{{ money }}</b>
      </p>
    }
    @if (details()) {
      @if (view().more; as more) {
        <p class="fa-card__text" data-testid="request-more">{{ more }}</p>
      }
      <dl class="fa-facts" data-testid="request-facts">
        @for (fact of asks(); track $index) {
          <div>
            <dt>{{ fact.label }}</dt>
            <dd>{{ fact.value }}</dd>
          </div>
        }
        @for (fact of sent(); track $index) {
          <div>
            <dt>{{ fact.label }}</dt>
            <dd>{{ fact.value }}</dd>
          </div>
        }
        @for (fact of facts(); track fact.label) {
          <div>
            <dt>{{ fact.label }}</dt>
            <dd>{{ fact.value }}</dd>
          </div>
        }
        <div>
          <dt>Asked</dt>
          <dd>{{ asked() }}</dd>
        </div>
        @if (answerBy(); as time) {
          <div>
            <dt>Answer by</dt>
            <dd>{{ time }}</dd>
          </div>
        }
      </dl>
      @if (offersAlways()) {
        <div class="fa-card__acts">
          <button
            type="button"
            class="fa-btn fa-btn--soft fa-btn--grow"
            [disabled]="busy() || pricing()"
            (click)="answer(DECISION.ALWAYS)"
            data-testid="allow-always"
          >
            Always approve this
          </button>
        </div>
      }
    }
    <div class="fa-card__acts" [style.flex-direction]="first() ? 'column' : 'row-reverse'">
      <button
        type="button"
        class="fa-btn"
        [class.fa-btn--soft]="!first()"
        [class.fa-btn--grow]="!first()"
        [disabled]="busy() || pricing()"
        (click)="answer(DECISION.ONCE)"
        data-testid="allow-once"
      >
        Approve
      </button>
      @if (!first()) {
        <button
          type="button"
          class="fa-btn fa-btn--soft fa-btn--grow"
          [disabled]="busy()"
          (click)="answer(DECISION.DENY)"
          data-testid="deny"
        >
          Reject
        </button>
      }
    </div>
    <div style="display: flex; margin: 8px 0 -8px">
      @if (first()) {
        <button
          type="button"
          class="fa-btn fa-btn--plain fa-btn--grow"
          [disabled]="busy()"
          (click)="answer(DECISION.DENY)"
          data-testid="deny"
        >
          Reject
        </button>
      }
      <button
        type="button"
        class="fa-btn fa-btn--plain fa-btn--link fa-btn--grow"
        [attr.aria-expanded]="details()"
        (click)="details.set(!details())"
        data-testid="details"
      >
        {{ details() ? 'Less' : 'Details' }}
      </button>
    </div>
  `,
})
export class ApprovalCard extends AgentRequestCardComponent {
  readonly first = input(false);
  protected readonly details = signal(false);

  protected readonly declared = computed(() => !!this.proposal().risks?.length);
  protected readonly risky = computed(
    () => !!this.proposal().asksEveryTime || !!this.proposal().confirmByName,
  );
  protected readonly cost = computed(() =>
    this.facts()
      .filter((fact) => fact.money)
      .map((fact) => fact.value)
      .join(', '),
  );
  protected readonly where = computed(() => {
    const target = this.proposal().target;
    return (
      this.view().place?.to ?? target?.projectName ?? target?.clusterName ?? 'Your installation'
    );
  });
  protected readonly why = computed(() => {
    const { lines } = this.view();
    const said = this.declared() ? [] : lines.map(({ says }) => says);
    return [`${this.agentLabel()} asks.`, ...said].join(' ');
  });
}
