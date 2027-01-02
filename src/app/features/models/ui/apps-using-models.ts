import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import type { ClusterModels } from '../data/models.service';
import { fullName, grouped, stateOf } from '../data/model-view';

@Component({
  selector: 'app-apps-using-models',
  imports: [FlButton, FlEmptyState, FlPanel, FlStatus, FlTable, RouterLink],
  template: `
    <fl-panel title="Applications that use them" [count]="rows().length" [flush]="true">
      @if (rows().length) {
        <div class="fl-table-wrap">
          <table flTable>
            <thead>
              <tr>
                <th scope="col">Application</th>
                <th scope="col">Model it asks first</th>
                <th scope="col" class="is-num">Tokens this month</th>
                <th scope="col" class="is-num">At most</th>
                <th scope="col">State</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr data-testid="using">
                  <td>
                    <a
                      class="fl-link font-medium"
                      [routerLink]="['/apps/applications', row.id, 'models']"
                      >{{ row.name }}</a
                    >
                  </td>
                  <td class="whitespace-normal">
                    {{ row.first }}
                    @if (row.others) {
                      <span class="text-fl-ink-muted">and {{ row.others }} more</span>
                    }
                  </td>
                  <td class="is-num">{{ row.used }}</td>
                  <td class="is-num">{{ row.most }}</td>
                  <td><fl-status [tone]="row.state.tone" [label]="row.state.label" /></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <fl-empty-state
          [compact]="true"
          title="No application uses a model"
          [body]="
            models().gateway === 'none' ? undefined : 'What reaches the models is still installed.'
          "
        >
          @if (models().gateway !== 'none') {
            <button
              flButton
              size="sm"
              type="button"
              [disabled]="busy()"
              (click)="removeGateway.emit()"
              data-testid="remove-gateway"
            >
              Remove it
            </button>
          }
        </fl-empty-state>
      }
    </fl-panel>
  `,
})
export class AppsUsingModels {
  readonly models = input.required<ClusterModels>();
  readonly busy = input(false);
  readonly removeGateway = output<void>();

  protected readonly rows = computed(() => {
    const { applications, gateway, sources } = this.models();
    return applications.map((access) => ({
      id: access.applicationId,
      name: access.applicationName ?? 'Unnamed',
      first: fullName(access.models[0], sources),
      others: access.models.length - 1,
      used: access.usedThisMonth == null ? '—' : grouped(access.usedThisMonth),
      most: access.tokensPerMonth ? grouped(access.tokensPerMonth) : 'No limit',
      state: stateOf(access, gateway),
    }));
  });
}
