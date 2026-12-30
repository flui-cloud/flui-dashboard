import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlertTone, FlAlert } from '../../../ui/patterns/alert';
import { ProblemPage } from '../../service/problem-page';

/** The gravest open problem of the application whose page this is on. */
@Component({
  selector: 'app-problem-banner',
  imports: [RouterLink, FlAlert],
  template: `
    @if (first(); as problem) {
      <fl-alert [tone]="tone()" [title]="problem.short">
        {{ problem.means || problem.detail }}
        <a
          alertActions
          class="fl-link text-fl-body-sm"
          [routerLink]="['/apps/applications', applicationId(), 'problems']"
          >{{ count() === 1 ? 'See the problem' : 'See all ' + count() + ' problems' }}</a
        >
      </fl-alert>
    }
  `,
})
export class ProblemBanner {
  readonly applicationId = input.required<string>();
  private readonly page = inject(ProblemPage);

  protected readonly first = computed(() => this.page.open()[0] ?? null);
  protected readonly count = computed(() => this.page.open().length);
  protected readonly tone = computed<AlertTone>(() =>
    this.first()?.severity === 'critical' ? 'error' : 'warning',
  );
}
