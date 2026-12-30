import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, resource } from '@angular/core';
import { isUnknownAddress } from '../../../core/state/http-error';
import { PermissionService } from '../../../core/services/permission.service';
import { ClusterLeftoversService, Leftover } from '../../service/cluster-leftovers.service';
import { ClusterService } from '../../service/cluster.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import { LEFTOVERS_SECTION, mayOpen } from './cluster-detail-sections';

const KINDS: Partial<Record<string, string>> = {
  'application-parts': 'Parts of a deleted application',
  'project-space': 'The space of a deleted project',
  'copy-space': 'The space a backup was loaded in, to fill a copy',
  service: 'A database or service made for a deleted application',
  install: 'An app recorded as removed, but still active',
  'stopped-removal': 'A removal that was never finished',
};

/** Only a plain `false` says there is none: what Flui does not know is never told as a no. */
function dataOf({ holdsData }: Leftover): { tone: StatusTone; label: string } {
  if (holdsData === false) return { tone: 'neutral', label: 'No data in it' };
  return holdsData
    ? { tone: 'warning', label: 'It may hold data' }
    : { tone: 'warning', label: 'Not known whether it holds data' };
}

@Component({
  selector: 'cluster-leftovers-tab',
  imports: [FlAlert, FlButton, FlEmptyState, FlErrorState, FlLoadingState, FlPanel, FlStatus],
  host: { class: 'fl-stack' },
  template: `
    <fl-panel title="Left behind" [count]="items().length || null" [flush]="true">
      @if (found.hasValue()) {
        <button
          panelActions
          flButton
          size="sm"
          type="button"
          [disabled]="found.isLoading()"
          (click)="found.reload()"
          data-testid="leftovers-again"
        >
          {{ found.isLoading() ? 'Looking…' : 'Look again' }}
        </button>
      }
      <p
        class="m-0 border-b border-fl-border-subtle px-4 py-3 text-fl-body-sm text-fl-ink-muted"
        data-testid="leftovers-intro"
      >
        What deleted applications, projects, copies and installs left behind on this cluster. Flui
        removes nothing listed here: what happens to it is for you to decide.
      </p>
      @if (isTooOld()) {
        <fl-empty-state
          title="This Flui cannot look for what was left behind yet"
          body="Update Flui to see it here."
          data-testid="leftovers-too-old"
        />
      } @else if (found.error()) {
        <fl-error-state
          title="Could not look for what was left behind"
          [reason]="reason()"
          (retry)="found.reload()"
        />
      } @else if (!found.hasValue()) {
        <div class="p-4"><fl-loading-state [rows]="4" /></div>
      } @else {
        @if (unverified(); as note) {
          <div class="border-b border-fl-border-subtle p-4 last:border-b-0">
            <fl-alert
              tone="warning"
              title="The cluster itself was not checked"
              data-testid="leftovers-unverified"
            >
              {{ note }} Only Flui's own records were read, so there may be more than what is shown.
            </fl-alert>
          </div>
        }
        @if (items().length) {
          <ul class="divide-y divide-fl-border-subtle">
            @for (item of items(); track $index) {
              <li
                class="flex flex-col gap-1.5 px-4 py-3 text-fl-body [overflow-wrap:anywhere]"
                data-testid="leftover"
              >
                <span class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <span class="flex min-w-0 flex-col">
                    <span class="font-medium">{{ item.name }}</span>
                    <span class="text-fl-body-sm text-fl-ink-muted">{{ item.what }}</span>
                  </span>
                  <fl-status [tone]="item.data.tone" [label]="item.data.label" />
                </span>
                <span class="text-fl-body-sm">{{ item.reason }}</span>
                <span class="text-fl-body-sm">{{ item.suggestion }}</span>
                @if (item.space || item.parts.length) {
                  <details class="text-fl-body-sm">
                    <summary class="cursor-pointer text-fl-ink-muted">Details</summary>
                    <ul class="fl-mono mt-1.5 flex flex-col gap-0.5 pl-4">
                      @if (item.space) {
                        <li>{{ item.space }}</li>
                      }
                      @for (part of item.parts; track $index) {
                        <li>{{ part }}</li>
                      }
                    </ul>
                  </details>
                }
              </li>
            }
          </ul>
        } @else if (!unverified()) {
          <fl-empty-state
            title="Nothing was left behind"
            body="Volumes with no application are listed under Storage."
            data-testid="leftovers-none"
          />
        }
      }
    </fl-panel>
  `,
})
export class ClusterLeftoversTabComponent {
  private readonly leftovers = inject(ClusterLeftoversService);
  private readonly permissions = inject(PermissionService);
  private readonly cluster = inject(ClusterService).cluster;

  protected readonly found = resource({
    params: () =>
      mayOpen(LEFTOVERS_SECTION, this.permissions) ? (this.cluster()?.id ?? undefined) : undefined,
    loader: ({ params: clusterId }) => this.leftovers.of(clusterId),
  });

  private readonly known = computed(() => (this.found.hasValue() ? this.found.value() : null));

  protected readonly items = computed(() =>
    (this.known()?.leftovers ?? []).map((left) => ({
      ...left,
      what: KINDS[left.kind] ?? 'Something else Flui found',
      data: dataOf(left),
    })),
  );

  protected readonly unverified = computed(() => {
    const known = this.known();
    if (!known || known.verified) return null;
    return known.note ?? 'This cluster could not be read.';
  });

  private readonly cause = computed(() => {
    const error = this.found.error();
    return error?.cause ?? error;
  });
  /** An API from before this page answers that the address itself is unknown to it. */
  protected readonly isTooOld = computed(() => isUnknownAddress(this.cause()));

  protected readonly reason = computed(() => {
    const cause = this.cause();
    const said =
      cause instanceof HttpErrorResponse
        ? cause.error?.message
        : (cause as Error | undefined)?.message;
    return typeof said === 'string' ? said : 'Flui did not answer';
  });
}
