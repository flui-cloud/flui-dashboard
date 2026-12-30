import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { FlTag } from '../../../ui/primitives/tag';
import { moment, timeLeft } from '../data/instance-view';
import { askAgain, pullRequestState, pullRequestUrl, shortCommit } from '../data/previews-view';
import { PreviewsStore } from '../data/previews.store';
import { instanceLink, stackQuery } from '../data/stack-links';
import { PreviewRequestDialogs } from './preview-request-dialog';

/** The pull requests Flui knows of, with how each of them is. */
@Component({
  selector: 'app-preview-requests',
  imports: [FlButton, FlDetails, FlEmptyState, FlPanel, FlStatus, FlTag, RouterLink],
  template: `
    <fl-panel title="Pull requests" [count]="rows().length" [flush]="true">
      <span panelActions class="flex flex-wrap items-center gap-2">
        @if (store.closed()) {
          <label class="fl-check">
            <input
              type="checkbox"
              [checked]="store.withClosed()"
              (change)="store.withClosed.set($any($event.target).checked)"
            />
            Show closed
          </label>
        }
        @if (store.mayAsk()) {
          <button
            flButton
            size="sm"
            type="button"
            (click)="dialogs.ask(store)"
            data-testid="ask-preview"
          >
            Preview a pull request
          </button>
        }
      </span>
      @if (rows().length) {
        <ul class="divide-y divide-fl-border-subtle text-fl-body">
          @for (row of rows(); track row.key) {
            <li
              class="grid items-start gap-x-6 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,2fr)]"
              data-testid="preview-row"
            >
              <span class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                <span class="font-medium [overflow-wrap:anywhere]">
                  @if (store.masked()) {
                    {{ row.key }}
                  } @else {
                    <a class="fl-link" [href]="row.url" target="_blank" rel="noopener">{{
                      row.key
                    }}</a>
                  }
                </span>
                @if (row.fork) {
                  <fl-tag>From a fork</fl-tag>
                }
                <span class="fl-mono text-fl-body-sm text-fl-ink-muted">{{ row.commit }}</span>
              </span>
              <span class="flex min-w-0 flex-col">
                <fl-status [tone]="row.status.tone" [label]="row.status.label" />
                @if (row.note) {
                  <fl-details label="Why" [about]="row.key" class="whitespace-pre-line">{{
                    row.note
                  }}</fl-details>
                }
              </span>
              <span class="flex flex-wrap items-center gap-2 empty:hidden sm:justify-end">
                @if (row.instanceId; as id) {
                  @if (row.goes) {
                    <span
                      class="text-fl-body-sm text-fl-ink-muted"
                      [title]="row.goesOn"
                      data-testid="preview-goes"
                      >{{ row.goes }}</span
                    >
                  }
                  <a
                    flButton
                    size="sm"
                    [routerLink]="link(id)"
                    [queryParams]="query()"
                    [attr.aria-label]="'Open the instance of ' + row.key"
                    >Open</a
                  >
                }
                @if (store.mayAsk() && row.again; as again) {
                  <button
                    flButton
                    size="sm"
                    type="button"
                    [attr.aria-label]="again + ' ' + row.key"
                    (click)="dialogs.ask(store, row)"
                  >
                    {{ again }}
                  </button>
                }
              </span>
            </li>
          }
        </ul>
      } @else {
        <fl-empty-state title="No pull requests yet" [body]="none()" />
      }
      @if (store.now()!.forks === undefined) {
        <p
          class="border-t border-fl-border-subtle px-4 py-2.5 text-fl-body-sm text-fl-ink-muted"
          data-testid="forks"
        >
          Pull requests from forks are never built.
        </p>
      }
    </fl-panel>
  `,
})
export class PreviewRequests {
  protected readonly store = inject(PreviewsStore);
  protected readonly dialogs = inject(PreviewRequestDialogs);

  protected readonly rows = computed(() =>
    this.store.pullRequests().map((pr) => ({
      ...pr,
      key: `${pr.repository} #${pr.number}`,
      url: pullRequestUrl(pr),
      fork: pr.fork,
      status: pullRequestState(pr, this.store.inDoubt(pr)),
      commit: shortCommit(pr.commit),
      goes: pr.goesAwayAt ? `Goes away ${timeLeft(pr.goesAwayAt)}` : '',
      goesOn: pr.goesAwayAt ? moment(pr.goesAwayAt) : '',
      again: this.store.repositories().includes(pr.repository)
        ? askAgain(pr, this.store.inDoubt(pr))
        : null,
    })),
  );
  protected readonly none = computed(() => {
    if (!this.store.repositories().length) {
      return 'Set up a repository of this stack first.';
    }
    return this.store.now()!.create
      ? 'The next one opened gets an instance.'
      : 'Preview one by its number.';
  });
  protected readonly query = computed(() => stackQuery(this.store.stack()?.projectId));
  protected readonly link = instanceLink;
}
