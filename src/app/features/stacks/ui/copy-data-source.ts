import { Component, computed, inject, input, model } from '@angular/core';
import { PermissionService } from '../../../core/services/permission.service';
import { FlPanel } from '../../../ui/patterns/panel';
import { needsDataRole } from '../data/real-data';

/** What a copy starts with. Data of the original is offered only to who may copy it. */
@Component({
  selector: 'app-copy-data-source',
  imports: [FlPanel],
  template: `
    <fl-panel title="Data">
      @if (mayCopy()) {
        <fieldset>
          <legend class="sr-only">What it starts with</legend>
          <div class="grid gap-3 md:grid-cols-2">
            @for (option of options; track option.id) {
              <label class="fl-radiocard">
                <input
                  type="radio"
                  name="copy-data"
                  [checked]="option.real === withData()"
                  [disabled]="disabled()"
                  (change)="withData.set(option.real)"
                  [attr.data-testid]="option.id"
                />
                <span class="fl-radiocard__text"
                  ><span class="fl-radiocard__title">{{ option.title }}</span
                  ><span class="fl-radiocard__desc">{{ option.what }}</span></span
                >
              </label>
            }
          </div>
        </fieldset>
      } @else {
        <p class="text-fl-body">It starts empty, or with the sample data flui.yaml prepares.</p>
        <p class="mt-1 text-fl-body-sm text-fl-ink-muted" data-testid="no-real-data">
          {{ needsRole }}
        </p>
      }
    </fl-panel>
  `,
})
export class CopyDataSource {
  private readonly permissions = inject(PermissionService);
  readonly withData = model.required<boolean>();
  readonly disabled = input(false);

  protected readonly mayCopy = computed(() => this.permissions.can('data:copy'));
  protected readonly needsRole = needsDataRole('Starting with the data of the original');
  protected readonly options = [
    {
      id: 'data-empty',
      real: false,
      title: 'Empty or sample data',
      what: 'Nothing the original wrote is copied.',
    },
    {
      id: 'data-real',
      real: true,
      title: 'Data of the original',
      what: 'Its real data, that of people included. You choose what is copied and from when, and confirm.',
    },
  ];
}
