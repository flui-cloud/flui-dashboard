import { Component, computed, inject } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { editStackLink, stackQuery } from '../data/stack-links';
import { StackPageStore } from '../data/stack-page.store';
import { CopiedData } from './copied-data';
import { StackComponentsPanel } from './stack-components-panel';
import { StackNotices } from './stack-notices';
import { StackSharedPanel } from './stack-shared-panel';

@Component({
  selector: 'app-stack-overview',
  imports: [CopiedData, FlAlert, StackComponentsPanel, StackNotices, StackSharedPanel],
  template: `
    @if (store.stack(); as stack) {
      @if (stack.partial) {
        <fl-alert title="You see part of this stack" data-testid="stack-partial">
          It holds applications you may not see. Only someone who sees all of them can change it.
        </fl-alert>
      }
      <app-copied-data [stack]="stack" />
      @if (store.notices().length) {
        <app-stack-notices
          [notices]="store.notices()"
          [mayChange]="store.mayChange()"
          [editLink]="editLink()"
          [editQuery]="editQuery()"
        />
      }
      <app-stack-components-panel [components]="store.components()" />
      <app-stack-shared-panel [shared]="store.shared()" />
    }
  `,
  host: { class: 'fl-stack' },
})
export class StackOverview {
  protected readonly store = inject(StackPageStore);
  protected readonly editLink = computed(() => editStackLink(this.store.stack()?.id ?? ''));
  protected readonly editQuery = computed(() => stackQuery(this.store.stack()?.projectId));
}
