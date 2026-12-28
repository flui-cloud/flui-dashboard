import { formatDate } from '@angular/common';
import {
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideChevronUp } from '@ng-icons/lucide';
import {
  AgentProposal,
  EstimateFact,
  PROPOSAL_DECISION,
  ProposalDecision,
  RequestAnswer,
  estimateFacts,
  offersAlways,
  splitAction,
} from '../../model/agent-cycle.models';
import { formatTimeSince } from '../../model/dns.models';
import { AgentCycleService } from '../../service/agent-cycle.service';
import { FlKeyValue, FlKvItem } from '../../../ui/patterns/key-value';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { ConfirmOptions, ConfirmService } from '../../../ui/overlays/confirm';
import { ToastService } from '../../../shared/services/toast.service';
import { riskOf } from './agent-request-risk';
import { isChoice, requestInView } from './request-in-view';
import { RequestLines } from './request-lines';

/** Who asks when the request comes from the chat of the dashboard. */
const ASSISTANT_KEY_ID = 'surface:assistant';
/** What Flui calls its own facts on the card, here and on the phone. */
const FLUI_FACTS = [
  'Resource',
  'From',
  'Goes to',
  'Project',
  'Cluster',
  'Action',
  'Route',
  'Cost',
  'Asked',
  'Answer by',
];

/** Spaces, signs and capitals do not make another name for whoever reads it. */
const plain = (label: string): string =>
  label
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

@Component({
  selector: 'app-agent-request-card',
  imports: [FlKeyValue, FlKvItem, FlLoadingState, FlButton, FlIcon, RequestLines],
  providers: [provideIcons({ lucideChevronDown, lucideChevronUp })],
  host: { class: 'block' },
  template: `
    <article class="flex flex-col gap-3 px-4 py-3" data-testid="request">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex min-w-0 flex-[1_1_18rem] flex-col gap-1">
          <div class="fl-row">
            <h3
              class="m-0 text-fl-body-sm font-semibold text-fl-ink"
              data-testid="request-sentence"
            >
              {{ view().what }}
            </h3>
            <span class="text-fl-caption text-fl-ink-muted" data-testid="request-asked">
              Asked {{ asked() }}
            </span>
          </div>
          @if (view().how; as how) {
            <p
              class="m-0 text-fl-body-sm text-fl-ink [overflow-wrap:anywhere]"
              data-testid="request-how"
            >
              {{ how }}
            </p>
          }
          <app-request-lines [view]="view()" [place]="false" />
          <p class="fl-mono m-0 text-fl-ink-muted" data-testid="request-who">
            <span class="text-fl-ink">{{ agentLabel() }}</span>
            @if (proposal().keyId && !fromChat()) {
              · key {{ proposal().keyId }}
            }
            @if (answerBy(); as time) {
              · answer by {{ time }}
            }
          </p>
        </div>

        <div class="fl-row" [class.opacity-50]="held() && !busy()">
          <button
            flButton="primary"
            size="sm"
            type="button"
            [disabled]="busy()"
            [attr.aria-disabled]="held() || null"
            (click)="answer(DECISION.ONCE)"
            data-testid="allow-once"
          >
            Allow once
          </button>
          @if (offersAlways()) {
            <button
              flButton
              size="sm"
              type="button"
              [disabled]="busy()"
              [attr.aria-disabled]="held() || null"
              (click)="answer(DECISION.ALWAYS)"
              data-testid="allow-always"
            >
              Allow always
            </button>
          }
          <button
            flButton="ghost"
            size="sm"
            type="button"
            [disabled]="busy()"
            [attr.aria-disabled]="held() || null"
            (click)="answer(DECISION.DENY)"
            data-testid="deny"
          >
            Deny
          </button>
        </div>
      </div>

      <fl-key-value class="fl-kv--compact" data-testid="request-facts">
        @for (fact of asks(); track $index) {
          <fl-kv-item [key]="fact.label" [mono]="true" data-testid="asked-fact">{{
            fact.value
          }}</fl-kv-item>
        }
        <fl-kv-item key="Action" [mono]="true">{{ verb() }}</fl-kv-item>
        <fl-kv-item key="Route" [mono]="true">{{ pattern() }}</fl-kv-item>
        @for (bound of bindings(); track bound.label) {
          <fl-kv-item [key]="bound.label" [mono]="true">{{ bound.value }}</fl-kv-item>
        }
        @for (fact of sent(); track $index) {
          <fl-kv-item [key]="fact.label" [mono]="true" data-testid="asked-fact">{{
            fact.value
          }}</fl-kv-item>
        }
        @for (fact of facts(); track fact.label) {
          <fl-kv-item [key]="fact.label" [mono]="true" data-testid="estimate-fact">
            <span class="fl-num" [class.font-semibold]="fact.money">{{ fact.value }}</span>
          </fl-kv-item>
        }
      </fl-key-value>

      @if (pricing()) {
        <fl-loading-state [rows]="2" data-testid="estimate-loading" />
      } @else if (priceError()) {
        <p class="m-0 text-fl-caption text-fl-ink-muted" data-testid="estimate-error">
          {{ priceError() }}
        </p>
      }

      @if (offersAlways()) {
        <p class="m-0 text-fl-caption text-fl-ink-secondary" data-testid="grants-line">
          Allow always grants exactly this:
          <code class="fl-mono text-fl-ink">{{ proposal().sentence }}</code>. No other action, no
          other resource.
        </p>
      } @else if (proposal().asksEveryTime) {
        <p class="m-0 text-fl-caption text-fl-ink-muted" data-testid="every-time-note">
          Allowed one time only: Flui asks again for the next one.
        </p>
      } @else {
        <p class="m-0 text-fl-caption text-fl-ink-muted" data-testid="no-always-note">
          This request did not state its own boundary, so there is no standing permission it could
          be turned into. It can be allowed this once.
        </p>
      }

      @if (estimateBody() !== null) {
        <div>
          <button
            flButton="ghost"
            size="sm"
            type="button"
            [attr.aria-expanded]="showEstimate()"
            (click)="showEstimate.set(!showEstimate())"
            data-testid="full-estimate"
          >
            <fl-icon [name]="showEstimate() ? 'lucideChevronUp' : 'lucideChevronDown'" />
            See full estimate
          </button>
        </div>
      }

      @if (showEstimate() && estimateBody() !== null) {
        <pre
          class="fl-mono m-0 max-h-72 overflow-auto whitespace-pre-wrap rounded-fl-md border border-fl-border bg-fl-surface-subtle p-3 text-fl-ink-secondary"
          data-testid="estimate-body"
          >{{ estimateJson() }}</pre>
      }
    </article>
  `,
})
export class AgentRequestCardComponent implements OnInit {
  private readonly cycle = inject(AgentCycleService);
  private readonly confirmer = inject(ConfirmService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toasts = inject(ToastService);
  private gone = false;

  readonly proposal = input.required<AgentProposal>();
  readonly agentName = input<string | null>(null);
  readonly busy = input(false);
  /** Answers nothing for a moment. Not `disabled`, which would take the focus away. */
  readonly held = input(false);

  readonly decide = output<RequestAnswer>();

  protected readonly DECISION = PROPOSAL_DECISION;

  protected readonly showEstimate = signal(false);
  protected readonly pricing = signal(false);
  protected readonly priceError = signal<string | null>(null);
  private readonly fetched = signal<unknown>(null);
  private priced: string | null = null;

  protected readonly offersAlways = computed(() => offersAlways(this.proposal()));

  protected readonly fromChat = computed(
    () => (this.proposal().requester?.keyId ?? this.proposal().keyId) === ASSISTANT_KEY_ID,
  );
  protected readonly agentLabel = computed(() => {
    if (this.fromChat()) return 'The assistant';
    return this.agentName() ?? this.proposal().requester?.keyName ?? 'A credential of yours';
  });

  protected readonly asked = computed(() =>
    formatTimeSince(this.proposal().createdAt).toLowerCase(),
  );

  protected readonly verb = computed(() => splitAction(this.proposal().action).verb);
  protected readonly pattern = computed(() => splitAction(this.proposal().action).pattern);

  /** What it acts on, as Flui knows it. */
  protected readonly asks = computed(() => {
    const { target, destination } = this.proposal();
    return [
      { label: 'Resource', value: target?.name },
      { label: 'From', value: this.view().place?.from ?? undefined },
      { label: 'Project', value: destination?.project ?? target?.projectName },
      { label: 'Cluster', value: destination?.cluster ?? target?.clusterName },
    ].filter((fact): fact is { label: string; value: string } => !!fact.value);
  });

  protected readonly bindings = computed(() =>
    Object.entries(this.proposal().binding ?? {}).map(([label, value]) => ({ label, value })),
  );

  /** The values of whoever asks, never under a name Flui uses for its own. */
  protected readonly sent = computed(() => {
    const { binding, parameters } = this.proposal();
    const taken = new Set(
      [
        ...FLUI_FACTS,
        ...this.view().choices.map((choice) => choice.of),
        ...[...this.bindings(), ...this.facts()].map(({ label }) => label),
      ].map(plain),
    );
    return (parameters ?? [])
      .filter((p) => !isChoice(p) && binding?.[p.name] !== p.value)
      .map(({ name, value, in: where }) => {
        if (where === 'query') return { label: `${name} (query)`, value };
        return { label: taken.has(plain(name)) ? `${name} (sent)` : name, value };
      });
  });

  protected readonly answerBy = computed(() => {
    const at = this.proposal().expiresAt;
    return at ? formatDate(at, 'HH:mm', this.locale) : null;
  });

  protected readonly estimateBody = computed<unknown>(() => {
    const own = this.proposal().estimate;
    if (own && Object.keys(own).length) return own;
    return this.fetched();
  });

  protected readonly facts = computed<EstimateFact[]>(() => estimateFacts(this.estimateBody()));

  protected readonly estimateJson = computed(() => {
    const body = this.estimateBody();
    return body === null ? '' : JSON.stringify(body, null, 2);
  });

  protected readonly view = computed(() => {
    const view = requestInView(this.proposal());
    return { ...view, what: view.what || 'A request with no sentence' };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.gone = true));
  }

  ngOnInit(): void {
    this.price();
  }

  private price(): void {
    const proposal = this.proposal();
    const ref = proposal.estimateRef;
    if (!ref || this.priced === ref) return;
    if (proposal.estimate && Object.keys(proposal.estimate).length) return;
    this.priced = ref;
    this.pricing.set(true);
    this.cycle.estimate(ref).subscribe({
      next: (body) => {
        this.fetched.set(body ?? null);
        this.pricing.set(false);
      },
      error: () => {
        this.pricing.set(false);
        this.priceError.set(
          `This request names ${ref} as its price, and that route did not answer. Decide on what the request says, not on a figure that is missing.`,
        );
      },
    });
  }

  protected async answer(decision: ProposalDecision): Promise<void> {
    if (this.held()) return;
    const proposal = this.proposal();
    const risk: ConfirmOptions | null = riskOf(proposal, decision, this.facts());
    if (risk && !(await this.confirmer.confirm(risk))) return;
    if (this.gone) {
      this.toasts.showWarning(
        'Nothing was sent: this request was already answered, or it ran out of time.',
      );
      return;
    }
    this.decide.emit({
      id: proposal.id,
      decision,
      ...(risk?.typeToConfirm ? { confirmName: risk.typeToConfirm } : {}),
    });
  }
}
