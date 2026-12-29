import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { OperatorsService } from '../../../core/api/api/operators.service';
import { OperatorDto } from '../../../core/api/model/operatorDto';
import { OperatorRunDto } from '../../../core/api/model/operatorRunDto';
import { whenBack } from '../../../core/state/when-back';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { formatTimeSince } from '../../model/dns.models';
import { IntroHelp } from '../../introductions/intro-help';
import { IntroStage } from '../../introductions/intro-stage';
import { isGoingOn, resultOf } from '../../model/operators.models';
import { OperatorCardComponent } from './operator-card.component';
import { OPERATOR_ICONS } from './operator-icons';

const LOOK_AGAIN_MS = 5_000;
const QUIET_MS = 30_000;
const RUNS_SHOWN = 12;

@Component({
  selector: 'app-operators',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    FlAlert,
    FlPageHeader,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlButton,
    FlIcon,
    IntroHelp,
    IntroStage,
    OperatorCardComponent,
  ],
  providers: [OPERATOR_ICONS],
  template: `
    <ng-template #first>
      <a flButton="primary" routerLink="/operators/new" data-testid="new">
        <fl-icon name="lucidePlus" />New Operator
      </a>
    </ng-template>

    @if (operators()?.length === 0 && !runs().length) {
      <app-intro-stage section="operators" [action]="first" />
    } @else {
      <div class="fl-page">
        <fl-page-header title="Operators">
          <app-intro-help headerStatus section="operators" [action]="first" />
          @if (operators()?.length) {
            <a headerActions flButton="primary" routerLink="/operators/new" data-testid="new">
              <fl-icon name="lucidePlus" />New
            </a>
          }
        </fl-page-header>

        @if (problem(); as said) {
          <fl-alert tone="error" title="That did not work">{{ said }}</fl-alert>
        }

        @if (operators(); as list) {
          @if (list.length) {
            <div class="fl-cards">
              @for (operator of list; track operator.id) {
                <app-operator-card
                  [operator]="operator"
                  [busy]="busy() === operator.id"
                  (look)="look(operator)"
                  (suspend)="suspend(operator)"
                  (resume)="resume(operator)"
                />
              }
            </div>
          } @else {
            <fl-empty-state
              icon="lucideBot"
              title="No Operator is on watch"
              body="What the previous ones found is still here."
            >
              <ng-container [ngTemplateOutlet]="first" />
            </fl-empty-state>
          }
          @if (runs().length) {
            <section class="flex flex-col gap-2">
              <h2 class="m-0 text-fl-section-title">Lately</h2>
              <ul class="fl-card fl-rows m-0 list-none !gap-0 !p-0">
                @for (run of shownRuns(); track run.id) {
                  <li>
                    <a
                      class="fl-row-link"
                      [routerLink]="['/operators/runs', run.id]"
                      data-testid="run"
                    >
                      <span class="fl-disc fl-disc--{{ run.result.tone }}">
                        <fl-icon
                          [name]="run.result.icon"
                          [size]="18"
                          [class.is-turning]="run.result.tone === 'progress'"
                        />
                      </span>
                      <span class="fl-row-link__text">
                        <span class="block truncate font-medium">{{ run.title }}</span>
                        <span class="fl-row-link__note block truncate"
                          >{{ run.application }} · {{ run.result.label }}</span
                        >
                      </span>
                      <time class="fl-row-link__note fl-num" [attr.datetime]="run.at">{{
                        run.since
                      }}</time>
                    </a>
                  </li>
                }
              </ul>
            </section>
          }
        } @else if (unread()) {
          <fl-error-state title="Flui did not answer" (retry)="load()" />
        } @else {
          <fl-loading-state [rows]="4" />
        }
      </div>
    }
  `,
})
export class OperatorsComponent {
  private readonly api = inject(OperatorsService);
  private readonly router = inject(Router);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private gone = false;

  protected readonly operators = signal<OperatorDto[] | null>(null);
  protected readonly runs = signal<OperatorRunDto[]>([]);
  protected readonly unread = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly problem = signal<string | null>(null);

  protected readonly shownRuns = computed(() =>
    this.runs().map((run) => ({
      id: run.id,
      title: run.conclusion?.headline ?? run.trigger.title,
      application: run.application.name,
      result: resultOf(run),
      at: run.createdAt,
      since: formatTimeSince(run.createdAt),
    })),
  );

  constructor() {
    whenBack(() => this.load());
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.timer);
    });
    void this.load();
  }

  protected async load(): Promise<void> {
    try {
      const [operators, runs] = await firstValueFrom(
        forkJoin([
          this.api.operatorsControllerList(),
          this.api.operatorsControllerRuns(undefined, undefined, RUNS_SHOWN),
        ]),
      );
      this.operators.set(operators);
      this.runs.set(runs);
      this.unread.set(false);
    } catch {
      this.unread.set(true);
    }
    clearTimeout(this.timer);
    if (this.gone || document.hidden) return;
    const busy = this.runs().some(isGoingOn);
    this.timer = setTimeout(() => void this.load(), busy ? LOOK_AGAIN_MS : QUIET_MS);
  }

  /** With one application there is nothing to choose. */
  protected look(operator: OperatorDto): Promise<unknown> {
    if (operator.applications.length !== 1 || operator.projects.length) {
      return this.router.navigate(['/operators', operator.id, 'look']);
    }
    return this.doing(operator, async () => {
      const run = await firstValueFrom(
        this.api.operatorsControllerRun(operator.id, {
          applicationId: operator.applications[0].id,
        }),
      );
      await this.router.navigate(['/operators/runs', run.id]);
    });
  }

  protected suspend(operator: OperatorDto): Promise<void> {
    return this.doing(operator, () =>
      firstValueFrom(this.api.operatorsControllerSuspend(operator.id)),
    );
  }

  protected resume(operator: OperatorDto): Promise<void> {
    return this.doing(operator, () =>
      firstValueFrom(this.api.operatorsControllerResume(operator.id)),
    );
  }

  private async doing(operator: OperatorDto, work: () => Promise<unknown>): Promise<void> {
    this.busy.set(operator.id);
    this.problem.set(null);
    try {
      await work();
      await this.load();
    } catch (error) {
      this.problem.set(saidBy(error));
    } finally {
      this.busy.set(null);
    }
  }
}

export function saidBy(error: unknown): string {
  const said =
    error instanceof HttpErrorResponse
      ? (error.error as { message?: string | string[] } | null)?.message
      : null;
  if (Array.isArray(said)) return said.join('. ');
  return said || 'Flui did not answer. Try again.';
}
