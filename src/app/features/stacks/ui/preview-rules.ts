import { Component, computed, inject, input } from '@angular/core';
import { FlKeyValue, FlKvItem } from '../../../ui/patterns/key-value';
import { FlStatus } from '../../../ui/primitives/status';
import { ClusterService } from '../../service/cluster.service';
import { previewRules } from '../data/previews-view';

/** What Flui does by itself for a pull request, at a glance. */
@Component({
  selector: 'app-preview-rules',
  imports: [FlKeyValue, FlKvItem, FlStatus],
  template: `
    <fl-key-value class="fl-kv--compact">
      @for (rule of rules(); track rule.when) {
        <fl-kv-item [key]="rule.when">
          @if (rule.loses) {
            <fl-status tone="warning" [label]="rule.what" />
          } @else {
            {{ rule.what }}
          }
        </fl-kv-item>
      }
    </fl-key-value>
  `,
})
export class PreviewRules {
  private readonly clusters = inject(ClusterService);
  readonly settings = input.required<Parameters<typeof previewRules>[0]>();
  protected readonly rules = computed(() =>
    previewRules(
      this.settings(),
      (id) => this.clusters.clusters().find((cluster) => cluster.id === id)?.name,
    ),
  );
}
