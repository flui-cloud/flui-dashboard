import { Component, DestroyRef, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideCircleHelp } from '@ng-icons/lucide';
import { map } from 'rxjs';
import { poll } from '../../../core/state/poll';
import { FlLineChart } from '../../../ui/patterns/chart';
import { FlKeyValue, FlKvItem } from '../../../ui/patterns/key-value';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { ProblemSubject, problemsLink } from '../../model/problem.models';
import { PROBLEM_VIEW, ProblemView } from '../../service/problem-view';
import { SEVERITY_STATUS } from '../application/crash-diagnoses/diagnosis-labels';

const LOOK_AGAIN_MS = 30_000;

type Measure = NonNullable<ReturnType<ProblemView['open']>[number]['measure']>;

/** What is wrong with an app or a cluster, what proves it, and what was wrong before. */
@Component({
  selector: 'app-problems-tab',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    FlPanel,
    FlTable,
    FlKeyValue,
    FlKvItem,
    FlLineChart,
    FlButton,
    FlStatus,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
  ],
  providers: [provideIcons({ lucideCircleCheck, lucideCircleHelp }), ProblemView, ...PROBLEM_VIEW],
  host: { class: 'fl-stack' },
  template: `
    <ng-template #proof let-problem>
      @if (problem.evidence?.message; as message) {
        <p class="m-0 text-fl-body-sm text-fl-ink-secondary" data-testid="message">
          {{ message }}
        </p>
      } @else if (!problem.evidence && problem.detail) {
        <p class="m-0 text-fl-body-sm text-fl-ink-secondary">{{ problem.detail }}</p>
      }
      @if (problem.evidence?.lines; as lines) {
        <pre
          class="fl-mono m-0 max-h-64 overflow-auto whitespace-pre-wrap rounded-fl-md border border-fl-border bg-fl-surface-subtle p-3 text-fl-ink"
          tabindex="0"
          role="region"
          aria-label="Last lines of the logs"
          data-testid="lines"
          >{{ lines }}</pre>
      }
    </ng-template>

    @switch (page.state()) {
      @case ('coming') {
        <fl-loading-state [rows]="4" />
      }
      @case ('here') {
        @for (problem of whole(); track problem.id) {
          <fl-panel [title]="ofCluster() ? problem.title : problem.short" data-testid="problem">
            <ng-container panelActions>
              <fl-status
                [tone]="severity[problem.severity].tone"
                [label]="severity[problem.severity].label"
              />
            </ng-container>
            <div class="flex flex-col gap-4">
              @if (problem.means) {
                <p class="m-0 text-fl-body-sm text-fl-ink">{{ problem.means }}</p>
              }
              <fl-key-value>
                <fl-kv-item key="For">{{ problem.lasts }}</fl-kv-item>
                @for (fact of problem.evidence?.facts ?? []; track fact.label) {
                  <fl-kv-item [key]="fact.label">{{ fact.value }}</fl-kv-item>
                }
                @for (fact of problem.more; track fact.label) {
                  <fl-kv-item [key]="fact.label">{{ fact.value }}</fl-kv-item>
                }
                @if (problem.measure; as m) {
                  <fl-kv-item [key]="m.label + ' now'">{{ m.number }} {{ m.says }}</fl-kv-item>
                }
              </fl-key-value>
              @if (problem.measure; as m) {
                @let chart = chartOf(m);
                <fl-line-chart
                  [series]="chart.series"
                  [max]="chart.max"
                  [yLabels]="chart.labels"
                  [critical]="chart.limit"
                  [reading]="m.label + ', now ' + m.number"
                />
              }
              <ng-container
                [ngTemplateOutlet]="proof"
                [ngTemplateOutletContext]="{ $implicit: problem }"
              />
              @if (problem.evidence?.change && view.mayChange()) {
                <p class="m-0 text-fl-body-sm text-fl-ink-secondary">
                  {{ problem.evidence?.change }}
                </p>
              }
              <div class="fl-row">
                @if (problem.evidence?.change; as change) {
                  @if (view.mayChange()) {
                    <button
                      flButton="primary"
                      type="button"
                      [disabled]="!!page.applying()"
                      (click)="view.accept(problem, change)"
                      data-testid="accept"
                    >
                      {{ page.applying() ? 'Changing…' : 'Make this change' }}
                    </button>
                  }
                }
                @if (problem.way; as way) {
                  <a
                    flButton
                    [routerLink]="way.link"
                    [queryParams]="problem.evidence?.query"
                    data-testid="way"
                    >{{ way.label }}</a
                  >
                }
                @if (view.asks()) {
                  <button
                    flButton="ghost"
                    type="button"
                    (click)="view.ask(problem.title)"
                    data-testid="ask"
                  >
                    Ask Flui
                  </button>
                }
              </div>
            </div>
          </fl-panel>
        }
        @if (inApps().length) {
          <fl-panel title="Apps with a problem" [count]="inApps().length" [flush]="true">
            <div class="fl-table-wrap">
              <table flTable density="dense">
                <thead>
                  <tr>
                    <th scope="col">App</th>
                    <th scope="col">Problem</th>
                    <th scope="col">For</th>
                  </tr>
                </thead>
                <tbody>
                  @for (problem of inApps(); track problem.id) {
                    <tr data-testid="in-app">
                      <td>
                        <a class="fl-link" [routerLink]="linkOf(problem)">{{
                          problem.subjectName
                        }}</a>
                      </td>
                      <td>
                        <fl-status
                          [tone]="severity[problem.severity].tone"
                          [label]="problem.short"
                        />
                      </td>
                      <td>{{ problem.lasts }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </fl-panel>
        }
        @if (!view.open().length) {
          <fl-panel>
            @if (view.unexplained()) {
              <fl-empty-state
                [compact]="true"
                icon="lucideCircleHelp"
                title="Flui does not know why yet"
                [body]="
                  view.name() +
                  ' is not well.' +
                  (view.readsLogs()
                    ? ' The last lines of its logs are the best place to look.'
                    : '')
                "
                data-testid="unexplained"
              >
                @if (view.readsLogs()) {
                  <a
                    flButton
                    size="sm"
                    [routerLink]="'/apps/applications/' + view.app()?.id + '/logs'"
                    >Open the logs</a
                  >
                }
              </fl-empty-state>
            } @else {
              <fl-empty-state
                [compact]="true"
                icon="lucideCircleCheck"
                [title]="blind() ? 'No problems in your apps' : 'No problems now'"
                [body]="
                  blind()
                    ? 'Problems of the servers are shown to those who manage this cluster.'
                    : 'When something goes wrong, you read here why.'
                "
                data-testid="none"
              />
            }
          </fl-panel>
        }
        @if (blind() && view.open().length) {
          <p class="m-0 text-fl-body-sm text-fl-ink-secondary" data-testid="blind">
            Problems of the servers are shown to those who manage this cluster.
          </p>
        }
        @if (view.past().length) {
          <fl-panel title="Earlier" [count]="view.past().length" [flush]="true">
            <div class="fl-table-wrap">
              <table flTable density="dense">
                <thead>
                  <tr>
                    <th scope="col">Problem</th>
                    <th scope="col">When</th>
                    <th scope="col" class="is-fit" aria-label="Details"></th>
                  </tr>
                </thead>
                <tbody>
                  @for (problem of view.past(); track problem.id) {
                    <tr data-testid="past">
                      <td class="whitespace-normal">
                        {{ ofCluster() ? problem.title : problem.short }}
                      </td>
                      <td class="whitespace-normal">{{ problem.when }}</td>
                      <td class="is-fit">
                        <button
                          flButton="ghost"
                          size="sm"
                          type="button"
                          [attr.aria-expanded]="view.shown() === problem.id"
                          (click)="view.toggle(problem)"
                        >
                          {{ view.shown() === problem.id ? 'Close' : 'Details' }}
                        </button>
                      </td>
                    </tr>
                    @if (view.shown() === problem.id) {
                      <tr>
                        <td colspan="3" class="whitespace-normal">
                          <div class="flex flex-col gap-3 py-2">
                            @if (problem.means) {
                              <p class="m-0 text-fl-body-sm text-fl-ink">{{ problem.means }}</p>
                            }
                            <ng-container
                              [ngTemplateOutlet]="proof"
                              [ngTemplateOutletContext]="{ $implicit: problem }"
                            />
                          </div>
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          </fl-panel>
        }
      }
      @case ('refused') {
        <fl-error-state title="You cannot see these problems" />
      }
      @default {
        <fl-error-state title="Flui did not answer" (retry)="load()" />
      }
    }
  `,
})
export class ProblemsTabComponent {
  protected readonly view = inject(ProblemView);
  protected readonly page = this.view.page;
  private readonly route = inject(ActivatedRoute);
  protected readonly severity = SEVERITY_STATUS;
  protected readonly ofCluster = computed(() => this.subject().kind === 'cluster');

  protected readonly blind = computed(() => this.ofCluster() && !this.page.seesServers());
  protected readonly linkOf = problemsLink;
  /** On the page of a cluster its apps are named only: each has a page of its own. */
  protected readonly inApps = computed(() =>
    this.ofCluster() ? this.view.open().filter((p) => p.subjectKind === 'application') : [],
  );
  protected readonly whole = computed(() => {
    const named = new Set(this.inApps());
    return this.view.open().filter((p) => !named.has(p));
  });

  private readonly subject = toSignal(
    this.route.parent!.paramMap.pipe(
      map((p): ProblemSubject => ({
        kind: this.route.snapshot.data['problemsOf'],
        id: p.get('id') ?? '',
      })),
    ),
    { requireSync: true },
  );

  constructor() {
    effect(() => {
      this.subject();
      untracked(() => this.load());
    });
    poll(() => this.load(), LOOK_AGAIN_MS, { destroyRef: inject(DestroyRef) });
  }

  protected load(): void {
    void this.view.load({ ...this.subject() });
  }

  protected chartOf({ label, points: measured, top, say }: Measure) {
    const points = measured.flatMap((p) => (p.value === null ? [] : [p.value]));
    const max = top ?? (Math.max(...points) * 1.15 || 1);
    return {
      series: [{ label, points }],
      max,
      labels: [max, max / 2, 0].map(say),
      limit: top ? { label: 'Limit', value: top } : undefined,
    };
  }
}
