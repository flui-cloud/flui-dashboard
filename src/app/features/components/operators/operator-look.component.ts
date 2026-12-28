import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { OperatorsService } from '../../../core/api/api/operators.service';
import { NamedDto } from '../../../core/api/model/namedDto';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { OPERATOR_ICONS } from './operator-icons';
import { saidBy } from './operators.component';

/** Which application to look at, when an Operator has more than one. */
@Component({
  selector: 'app-operator-look',
  imports: [
    RouterLink,
    FlAlert,
    FlField,
    FlPageHeader,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlButton,
    FlIcon,
  ],
  providers: [OPERATOR_ICONS],
  template: `
    <div class="fl-page">
      <fl-page-header
        title="Look at"
        [breadcrumb]="[{ label: 'Operators', link: '/operators' }, { label: 'Look at' }]"
      />
      @if (problem(); as said) {
        <fl-alert tone="error" title="That did not work">{{ said }}</fl-alert>
      }
      @if (applications(); as list) {
        @if (list.length) {
          <div class="fl-choices" role="group" aria-label="Application">
            @for (application of list; track application.id) {
              <button
                type="button"
                class="fl-choice"
                [attr.aria-pressed]="chosen() === application.id"
                (click)="chosen.set(application.id)"
              >
                <fl-icon name="lucidePackage" [size]="20" />{{ application.name }}
              </button>
            }
          </div>
          <fl-field label="Your question (optional)" for="question">
            <div class="fl-input fl-input--lg">
              <input
                #question
                id="question"
                maxlength="500"
                placeholder="Why is it slow today?"
                autocomplete="off"
              />
            </div>
          </fl-field>
          <button
            flButton="primary"
            type="button"
            [disabled]="!chosen() || busy()"
            (click)="look(question.value)"
            data-testid="look"
          >
            <fl-icon name="lucideSearch" />Look now
          </button>
        } @else {
          <fl-empty-state icon="lucidePackage" title="No applications yet">
            <a flButton [routerLink]="['/operators', id()]">Choose some</a>
          </fl-empty-state>
        }
      } @else if (unread()) {
        <fl-error-state title="Flui did not answer" (retry)="load()" />
      } @else {
        <fl-loading-state [rows]="3" />
      }
    </div>
  `,
})
export class OperatorLookComponent {
  private readonly api = inject(OperatorsService);
  private readonly router = inject(Router);

  protected readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { requireSync: true },
  );
  protected readonly applications = signal<NamedDto[] | null>(null);
  protected readonly chosen = signal<string | null>(null);
  protected readonly unread = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.unread.set(false);
    try {
      const list = await firstValueFrom(this.api.operatorsControllerApplications(this.id()));
      this.applications.set(list);
      if (list.length === 1) this.chosen.set(list[0].id);
    } catch {
      this.unread.set(true);
    }
  }

  protected async look(question: string): Promise<void> {
    const applicationId = this.chosen();
    if (!applicationId) return;
    this.busy.set(true);
    this.problem.set(null);
    try {
      const run = await firstValueFrom(
        this.api.operatorsControllerRun(this.id(), {
          applicationId,
          question: question.trim() || undefined,
        }),
      );
      await this.router.navigate(['/operators/runs', run.id], { replaceUrl: true });
    } catch (error) {
      this.problem.set(saidBy(error));
      this.busy.set(false);
    }
  }
}
