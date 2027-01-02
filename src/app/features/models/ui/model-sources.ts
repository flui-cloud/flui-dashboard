import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideCloud } from '@ng-icons/lucide';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlStatus } from '../../../ui/primitives/status';
import { providerLabel } from '../../components/cluster/cluster-overview-view';
import type { ProviderType } from '../../model/cluster.models';
import type { ClusterModels, ModelSource } from '../data/models.service';
import { asked, shortName, staysHere, usedBy } from '../data/model-view';

const NAMED = 3;

@Component({
  selector: 'app-model-sources',
  imports: [FlButton, FlDetails, FlEmptyState, FlIcon, FlPanel, FlStatus, FlTable, RouterLink],
  providers: [provideIcons({ lucideCloud })],
  template: `
    <fl-panel title="Where answers come from" [flush]="true">
      @if (rows().length) {
        <div class="fl-table-wrap">
          <table flTable>
            <thead>
              <tr>
                <th scope="col">Answers come from</th>
                <th scope="col">What is asked</th>
                <th scope="col">Models</th>
                <th scope="col" class="is-num">Applications</th>
                <th scope="col" class="is-fit"><span class="fl-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track $index) {
                <tr data-testid="source">
                  <td>
                    @if (row.source.applicationId) {
                      <a
                        class="fl-link font-medium"
                        [routerLink]="['/apps/applications', row.source.applicationId]"
                        >{{ row.source.label }}</a
                      >
                    } @else {
                      <span class="font-medium">{{ row.source.label }}</span>
                    }
                    <div class="text-fl-caption text-fl-ink-muted">{{ row.kind }}</div>
                  </td>
                  <td>
                    @if (row.goes.tone === 'neutral') {
                      <span class="fl-status fl-status--neutral">
                        <fl-icon name="lucideCloud" [size]="14" />{{ row.goes.label }}
                      </span>
                    } @else {
                      <fl-status [tone]="row.goes.tone" [label]="row.goes.label" />
                    }
                  </td>
                  <td class="whitespace-normal">
                    @if (row.source.problem) {
                      <fl-status tone="warning" label="Does not answer" />
                    } @else if (row.more) {
                      <fl-details [label]="row.models">{{ row.more }}</fl-details>
                    } @else {
                      {{ row.models }}
                    }
                  </td>
                  <td class="is-num">{{ row.apps }}</td>
                  <td class="is-fit">
                    @if (row.source.connectionId) {
                      <button
                        flButton
                        size="sm"
                        type="button"
                        [attr.aria-label]="'Edit ' + row.source.label"
                        (click)="edit.emit(row.source)"
                      >
                        Edit
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <fl-empty-state
          title="No model yet"
          body="Connect an account of a provider, or install a model server on this cluster."
        >
          <button flButton="primary" type="button" (click)="connect.emit()">
            Connect an account
          </button>
          <a flButton routerLink="/apps/catalog">Open the catalog</a>
        </fl-empty-state>
      }
      @if (withheld(); as names) {
        <div class="border-t border-fl-border-subtle px-4 py-2" data-testid="withheld">
          <fl-details [label]="names + ' is not offered to applications'">
            The key Flui has there can also create and delete servers. Make one there that can only
            use models, and connect it here.
          </fl-details>
        </div>
      }
    </fl-panel>
  `,
})
export class ModelSources {
  readonly models = input.required<ClusterModels>();
  readonly edit = output<ModelSource>();
  readonly connect = output<void>();

  protected readonly rows = computed(() =>
    this.models().sources.map((source) => {
      const names = source.models.map(shortName);
      const more = names.length - NAMED;
      return {
        source,
        kind: staysHere(source) ? 'Application of this cluster' : 'Connected account',
        goes: asked(source),
        more: names.slice(NAMED).join(', '),
        models: names.length
          ? names.slice(0, NAMED).join(', ') + (more > 0 ? ` and ${more} more` : '')
          : 'None yet',
        apps: usedBy(source, this.models()),
      };
    }),
  );
  protected readonly withheld = computed(() =>
    this.models()
      .withheld.map((provider) => {
        const label = providerLabel(provider as ProviderType);
        return label === 'Unknown' ? provider : label;
      })
      .join(', '),
  );
}
