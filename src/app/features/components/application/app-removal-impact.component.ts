import { Component, computed, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { knowsServices } from '../../model/removal-preview';
import { RemovalPreview } from '../../service/application.service';

/** What a removal takes and what it leaves. What could not be read is said to be unknown, never none. */
@Component({
  selector: 'app-removal-impact',
  imports: [FlAlert],
  host: { class: 'flex flex-col gap-2' },
  template: `
    @let p = preview();
    @if (!p.volumesKnown) {
      <fl-alert tone="warning" title="Stored data unknown">
        The volumes this would delete could not be read from the cluster. Assume data will be lost —
        it is not known to be none.
      </fl-alert>
    }
    @if (p.dataWarning || services().length || p.volumes.length) {
      <fl-alert tone="error" title="Data will be deleted">
        <span class="flex flex-col gap-1.5">
          @if (p.dataWarning) {
            <span data-testid="data-warning">{{ p.dataWarning }}</span>
          }
          <ul class="flex flex-col gap-0.5">
            @for (s of services(); track s.applicationId) {
              <li class="flex items-center justify-between gap-2" data-testid="removed-service">
                <span class="truncate font-medium">{{ s.serviceName }}</span>
                <span class="shrink-0">{{ s.block }}</span>
              </li>
            }
            @for (v of p.volumes; track v.namespace + '/' + v.name) {
              <li class="flex items-center justify-between gap-2">
                <span class="fl-mono truncate">{{ v.name }}</span>
                <span class="shrink-0 font-medium">{{ v.sizeLabel }}</span>
              </li>
            }
          </ul>
        </span>
      </fl-alert>
    } @else if (p.volumesKnown) {
      <p class="text-fl-body-sm text-fl-ink-muted">No persistent volume is attached to it.</p>
    }
    @if (!known()) {
      @if (p.removes === 'catalog-install') {
        <fl-alert tone="error" title="Its databases go too" data-testid="services-always">
          Databases created only for it are always deleted with it, with their data. This version of
          Flui does not list them.
        </fl-alert>
      } @else {
        <p class="text-fl-body-sm text-fl-ink-muted" data-testid="services-unknown">
          This version of Flui does not say what happens to databases created for it. Check them
          before you delete.
        </p>
      }
    }
    @if (p.keptNote) {
      <p class="text-fl-body-sm text-fl-ink-muted" data-testid="kept-note">{{ p.keptNote }}</p>
    }
    @if (p.backupNote) {
      <p class="text-fl-body-sm text-fl-ink-muted" data-testid="backup-note">{{ p.backupNote }}</p>
    }
    @if (p.previewNote) {
      <p class="text-fl-body-sm text-fl-ink-muted" data-testid="preview-note">
        {{ p.previewNote }}
      </p>
    }
  `,
})
export class AppRemovalImpactComponent {
  readonly preview = input.required<RemovalPreview>();

  protected readonly known = computed(() => knowsServices(this.preview()));
  protected readonly services = computed(() =>
    this.known() ? (this.preview().snapshotOffer ?? []) : [],
  );
}
