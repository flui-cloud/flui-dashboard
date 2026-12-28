import { Component, computed, input } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { FlDetails } from '../../../ui/patterns/details';
import { FlIcon } from '../../../ui/primitives/icon';
import { RequestInView, rowsOf } from './request-in-view';

/** What happens if a request is allowed: the risk in view, the explanation closed. */
@Component({
  selector: 'app-request-lines',
  imports: [FlDetails, FlIcon],
  providers: [provideIcons({ lucideTriangleAlert })],
  host: {
    class: 'flex flex-col gap-1 text-fl-body-sm',
    '[class.hidden]': '!view().lines.length && !rows().length',
  },
  template: `
    @if (rows().length) {
      <dl
        class="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 py-1"
        data-testid="request-choices"
      >
        @for (choice of rows(); track $index) {
          <dt class="text-fl-ink-muted">{{ choice.of }}</dt>
          <dd class="m-0 text-fl-ink [overflow-wrap:anywhere]">{{ choice.says }}</dd>
        }
      </dl>
    }
    @for (line of view().lines; track $index) {
      <p
        class="m-0 flex items-start gap-1.5"
        [class]="line.risk ? 'font-medium text-fl-ink' : 'text-fl-ink-secondary'"
        [attr.data-testid]="line.risk ? 'request-risk' : 'request-consequence'"
      >
        @if (line.risk) {
          <fl-icon class="mt-0.5 shrink-0 text-fl-warning" name="lucideTriangleAlert" [size]="14" />
        }
        <span>
          @if (!view().more && !line.risk) {
            <span class="font-medium text-fl-ink">If you allow it:</span>
          }
          {{ line.says }}
        </span>
      </p>
    }
    @if (view().more; as more) {
      <fl-details label="What it means" [about]="'on: ' + view().what">{{ more }}</fl-details>
    }
  `,
})
export class RequestLines {
  readonly view = input.required<RequestInView>();
  /** Off where the page already says where it goes. */
  readonly place = input(true);

  protected readonly rows = computed(() => {
    const view = this.view();
    return this.place() ? rowsOf(view) : view.choices;
  });
}
