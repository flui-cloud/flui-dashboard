import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { ProvidersService } from '../../service/providers.service';
import {
  ProviderConfigurationDto,
  ProviderDefinitionDto,
  ProviderRegionDto,
} from '../../../core/api';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { ProviderWizardService } from '../../../shared/services/provider-wizard.service';
import { offeredRegions } from '../../../shared/utils/offered-regions';
import { ProviderWizardRegions } from './provider-wizard-regions';

@Component({
  selector: 'provider-regions-panel',
  imports: [
    FlAlert,
    FlButton,
    FlPanel,
    FlTable,
    FlEmptyState,
    FlLoadingState,
    FlStatus,
    ProviderWizardRegions,
  ],
  host: { class: 'fl-stack' },
  template: `
    <fl-panel title="Enabled regions" [count]="enabledRegionObjects().length" [flush]="!editing()">
      @if (canChange() && !editing() && supportedRegions().length > 1) {
        <button
          panelActions
          flButton
          size="sm"
          type="button"
          data-testid="provider-regions-edit"
          (click)="edit()"
        >
          Change
        </button>
      }
      @if (isLoadingRegions()) {
        <fl-loading-state [rows]="3" />
      } @else if (editing()) {
        <div class="fl-stack">
          <p class="m-0 text-fl-body-sm text-fl-ink-muted">
            New clusters are offered these regions. Clusters already running are not touched.
          </p>
          <app-provider-wizard-regions
            [regions]="supportedRegions()"
            [selected]="picked()"
            (toggled)="toggle($event)"
          />
          @if (saveError()) {
            <fl-alert tone="error" title="The regions were not saved">{{ saveError() }}</fl-alert>
          }
          <div class="fl-row">
            <button
              flButton="primary"
              size="sm"
              type="button"
              data-testid="provider-regions-save"
              [disabled]="saving() || picked().length === 0"
              (click)="save()"
            >
              {{ saving() ? 'Saving…' : 'Save' }}
            </button>
            <button
              flButton
              size="sm"
              type="button"
              data-testid="provider-regions-cancel"
              [disabled]="saving()"
              (click)="editing.set(false)"
            >
              Cancel
            </button>
          </div>
        </div>
      } @else if (enabledRegionObjects().length > 0) {
        <div class="fl-table-wrap">
          <table flTable density="dense" data-testid="provider-regions-table">
            <thead>
              <tr>
                <th scope="col">Region</th>
                <th scope="col">Code</th>
                <th scope="col">Location</th>
                <th scope="col">Availability</th>
              </tr>
            </thead>
            <tbody>
              @for (region of enabledRegionObjects(); track region.id) {
                <tr [attr.data-testid]="'provider-region-' + region.id">
                  <td>{{ region.displayName || region.name || region.id }}</td>
                  <td class="fl-mono">{{ region.id }}</td>
                  <td>{{ region.location || region.country || '—' }}</td>
                  <td>
                    <fl-status
                      [tone]="region.available === false ? 'warning' : 'success'"
                      [label]="region.available === false ? 'Unavailable' : 'Available'"
                    />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <fl-empty-state
          [compact]="true"
          title="No regions to show"
          body="The regions of this provider could not be read."
        />
      }
    </fl-panel>
  `,
})
export class ProviderRegionsPanelComponent {
  private readonly providersService = inject(ProvidersService);
  private readonly wizardService = inject(ProviderWizardService);

  provider = input.required<ProviderDefinitionDto>();
  configuration = input.required<ProviderConfigurationDto>();
  canChange = input(false);

  protected readonly editing = signal(false);
  protected readonly picked = signal<string[]>([]);
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');

  protected isLoadingRegions = signal(false);
  private readonly fetchedRegions = signal<ProviderRegionDto[] | null>(null);

  protected supportedRegions = computed<ProviderRegionDto[]>(() => {
    const fetched = this.fetchedRegions();
    if (fetched?.length) return fetched;
    return this.provider().capabilities?.supportedRegions ?? [];
  });

  protected enabledRegionObjects = computed<ProviderRegionDto[]>(() =>
    offeredRegions(this.supportedRegions(), this.configuration().enabledRegions),
  );

  constructor() {
    effect(() => {
      const id = this.provider().id;
      const fromCapabilities = this.provider().capabilities?.supportedRegions ?? [];
      if (
        !id ||
        fromCapabilities.length ||
        this.fetchedRegions() !== null ||
        this.isLoadingRegions()
      )
        return;
      this.loadRegions(id);
    });
  }

  protected edit(): void {
    this.picked.set(this.enabledRegionObjects().map((region) => region.id));
    this.saveError.set('');
    this.editing.set(true);
  }

  protected toggle(id: string): void {
    this.picked.update((ids) =>
      ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
    );
  }

  protected async save(): Promise<void> {
    if (this.saving() || this.picked().length === 0) return;
    this.saving.set(true);
    this.saveError.set('');
    try {
      const provider = this.provider().id;
      const saved = await this.providersService.updateRegions(provider, {
        enabledRegions: this.picked(),
      });
      this.wizardService.chooseRegions(provider, saved.enabledRegions);
      this.editing.set(false);
    } catch {
      this.saveError.set('Nothing was changed. Try again.');
    } finally {
      this.saving.set(false);
    }
  }

  private async loadRegions(id: string): Promise<void> {
    this.isLoadingRegions.set(true);
    try {
      const regions = await this.providersService.getProviderRegions(id);
      this.fetchedRegions.set(regions as ProviderRegionDto[]);
    } catch {
      this.fetchedRegions.set([]);
    } finally {
      this.isLoadingRegions.set(false);
    }
  }
}
