import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { FlTag } from '../../../ui/primitives/tag';
import { CopiesService, Instance } from '../data/copies.service';
import { copyErrorText } from '../data/copy-errors';
import { openToAnybody } from '../data/instance-network';
import {
  goesAt,
  goesSooner,
  isMoving,
  moment,
  sleepText,
  stateView,
  timeLeft,
  versionText,
} from '../data/instance-view';
import { realDataMark } from '../data/real-data';
import { whileMoving } from '../data/while-moving';
import { StackAccess } from '../data/stack-access';
import { instanceLink, newInstanceLink, stackQuery } from '../data/stack-links';
import { StackPageStore } from '../data/stack-page.store';
import { InstanceDefaultsPanel } from './instance-defaults-panel';
import { NotReadAgain } from './not-read-again';

@Component({
  selector: 'app-stack-instances-tab',
  imports: [
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlPanel,
    FlStatus,
    FlTable,
    FlTag,
    InstanceDefaultsPanel,
    NotReadAgain,
    RouterLink,
    FlDetails,
  ],
  template: `
    @if (store.stack(); as stack) {
      <fl-panel title="Temporary instances" [count]="rows()?.length ?? null" [flush]="true">
        @if (rows()?.length || withRemoved()) {
          <span panelActions class="flex flex-wrap items-center gap-2">
            <label class="fl-check">
              <input
                type="checkbox"
                [checked]="withRemoved()"
                (change)="withRemoved.set($any($event.target).checked)"
              />
              Show removed
            </label>
            @if (mayCreate()) {
              <a
                flButton
                size="sm"
                [routerLink]="createLink(stack.id)"
                [queryParams]="query(stack.projectId)"
                data-testid="new-instance"
                >Create an instance</a
              >
            }
          </span>
        }
        @if (stale(); as reason) {
          <app-not-read-again class="p-4" [reason]="reason" (retry)="answer.reload()" />
        }
        @if (problem(); as reason) {
          <fl-error-state
            title="Could not load the instances"
            [reason]="reason"
            (retry)="answer.reload()"
          />
        } @else if (!rows()) {
          <fl-loading-state [rows]="3" />
        } @else if (!rows()!.length) {
          <fl-empty-state
            title="No temporary instances"
            body="A copy of this stack, to try a branch or a change. It goes away by itself."
          >
            @if (mayCreate() && !withRemoved()) {
              <a
                flButton="primary"
                [routerLink]="createLink(stack.id)"
                [queryParams]="query(stack.projectId)"
                data-testid="new-instance"
                >Create an instance</a
              >
            }
          </fl-empty-state>
        } @else {
          <div class="fl-table-wrap">
            <table flTable class="fl-table--cards" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Instance</th>
                  <th scope="col" role="columnheader">Status</th>
                  <th scope="col" role="columnheader">Goes away</th>
                  <th scope="col" role="columnheader">Address</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                @for (row of rows(); track row.id) {
                  <tr role="row" data-testid="instance-row">
                    <th scope="row" role="rowheader">
                      <a
                        class="fl-link"
                        [routerLink]="link(row.id)"
                        [queryParams]="query(stack.projectId)"
                        >{{ row.name }}</a
                      >
                      @if (row.fork) {
                        <fl-tag class="ml-2">From a fork</fl-tag>
                      }
                      @if (row.opens) {
                        <fl-tag class="ml-2" data-testid="opens">Open to anybody</fl-tag>
                      }
                      @if (row.real; as real) {
                        <div>
                          <fl-status
                            [tone]="real.tone"
                            [label]="real.label"
                            data-testid="real-mark"
                          />
                        </div>
                      }
                      @if (row.versions) {
                        <div class="text-fl-caption font-normal text-fl-ink-muted">
                          {{ row.versions }}
                        </div>
                      }
                    </th>
                    <td role="cell" data-label="Status">
                      <fl-status [tone]="row.status.tone" [label]="row.status.label" />
                      @if (row.sleeps) {
                        <div class="text-fl-caption text-fl-ink-muted">{{ row.sleeps }}</div>
                      }
                    </td>
                    <td
                      role="cell"
                      [title]="row.endTitle"
                      [class.is-none]="row.end === '—'"
                      data-label="Goes away"
                    >
                      {{ row.end }}
                      @if (row.closed) {
                        <div class="text-fl-caption whitespace-normal text-fl-ink-muted">
                          Its pull request is closed
                        </div>
                      }
                    </td>
                    <td
                      role="cell"
                      data-label="Address"
                      class="min-w-52 break-all whitespace-normal"
                      [class.is-none]="!row.addresses.length"
                    >
                      @for (address of row.addresses; track address.url) {
                        <a
                          class="fl-link block"
                          [href]="address.url"
                          target="_blank"
                          rel="noopener"
                          >{{ address.url }}</a
                        >
                      } @empty {
                        —
                      }
                      @if (row.open; as said) {
                        <fl-details
                          class="break-normal"
                          label="Open to anybody"
                          [about]="row.name"
                          [items]="[said]"
                          data-testid="open-to-anybody"
                        />
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </fl-panel>
      @if (stack.saved && stack.instanceDefaults !== undefined) {
        <app-instance-defaults-panel [stack]="stack" />
      }
    }
  `,
  host: { class: 'fl-stack' },
})
export class StackInstancesTab {
  protected readonly store = inject(StackPageStore);
  private readonly copies = inject(CopiesService);
  private readonly access = inject(StackAccess);

  protected readonly withRemoved = signal(false);
  protected readonly answer = resource({
    params: () => {
      const stack = this.store.stack();
      return stack
        ? { projectId: stack.projectId, id: stack.id, removed: this.withRemoved() }
        : undefined;
    },
    loader: ({ params }) => this.copies.instances(params, params.removed),
  });
  private readonly known = linkedSignal<Instance[] | undefined, Instance[] | null>({
    source: () => (this.answer.hasValue() ? this.answer.value() : undefined),
    computation: (now, before) => now ?? before?.value ?? null,
  });

  protected readonly rows = computed(() => this.known()?.map(rowOf) ?? null);
  private readonly failure = computed(() => {
    const error = this.answer.error();
    return error ? copyErrorText(error.cause ?? error, 'read') : null;
  });
  protected readonly problem = computed(() => (this.known() ? null : this.failure()));
  protected readonly stale = computed(() => (this.known() ? this.failure() : null));
  protected readonly mayCreate = computed(() => {
    const stack = this.store.stack();
    return !!stack && this.access.mayCopyThis(stack);
  });

  protected readonly createLink = newInstanceLink;
  protected readonly link = instanceLink;
  protected readonly query = stackQuery;

  constructor() {
    whileMoving(
      () => !!this.known()?.some((i) => isMoving(i)),
      () => this.answer.reload(),
    );
  }
}

function rowOf(instance: Instance) {
  const gone = instance.state === 'removed';
  const end = gone ? instance.removedAt : goesAt(instance);
  const leaving = instance.removalAskedAt && !gone;
  return {
    id: instance.id,
    name: instance.name,
    fork: !!instance.origin.pullRequest?.fork,
    real: realDataMark(instance),
    status: stateView(instance),
    versions: instance.versions
      .map((v) => `${v.component}: ${versionText(v.from, v.ref)}`)
      .join(' · '),
    sleeps: sleepText(instance),
    end: gone || leaving ? '—' : timeLeft(goesAt(instance)),
    closed: !gone && !leaving && goesSooner(instance),
    endTitle: end ? moment(end) : '',
    addresses: instance.addresses ?? [],
    open: instance.addresses?.length ? openToAnybody(instance) : null,
    opens: !gone && instance.signIn === false && !instance.addresses?.length,
  };
}
