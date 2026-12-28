import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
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
  imports: [FlButton, FlEmptyState, FlPanel, FlStatus, FlTable, FlTag, RouterLink],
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
        <div class="fl-table-wrap">
          <table flTable>
            <thead>
              <tr>
                <th scope="col">Pull request</th>
                <th scope="col">Status</th>
                <th scope="col">Commit</th>
                <th scope="col">Instance</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.key) {
                <tr data-testid="preview-row">
                  <th scope="row">
                    @if (store.masked()) {
                      {{ row.repository }} #{{ row.number }}
                    } @else {
                      <a class="fl-link" [href]="row.url" target="_blank" rel="noopener"
                        >{{ row.repository }} #{{ row.number }}</a
                      >
                    }
                    @if (row.fork) {
                      <fl-tag class="ml-2">From a fork</fl-tag>
                    }
                  </th>
                  <td class="min-w-52 whitespace-normal">
                    <fl-status [tone]="row.status.tone" [label]="row.status.label" />
                    @if (row.note) {
                      <div class="text-fl-caption whitespace-pre-line text-fl-ink-muted">
                        {{ row.note }}
                      </div>
                    }
                  </td>
                  <td class="fl-mono">{{ row.commit }}</td>
                  <td>
                    <span class="flex flex-wrap items-center gap-2">
                      @if (row.instanceId; as id) {
                        <a class="fl-link" [routerLink]="link(id)" [queryParams]="query()"
                          >Open the instance</a
                        >
                        @if (row.goes) {
                          <span
                            class="text-fl-caption text-fl-ink-muted"
                            [title]="row.goesOn"
                            data-testid="preview-goes"
                            >{{ row.goes }}</span
                          >
                        }
                      }
                      @if (store.mayAsk() && row.again; as again) {
                        <button
                          flButton
                          size="sm"
                          type="button"
                          [attr.aria-label]="again + ' #' + row.number"
                          (click)="dialogs.ask(store, row)"
                        >
                          {{ again }}
                        </button>
                      }
                      @if (!row.instanceId && !(store.mayAsk() && row.again)) {
                        —
                      }
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <fl-empty-state title="No pull requests yet" [body]="none()" />
      }
      @if (store.now()!.forks === undefined) {
        <p
          class="border-t border-fl-border-subtle px-4 py-2.5 text-fl-body-sm text-fl-ink-muted"
          data-testid="forks"
        >
          Pull requests from forks are never built: their code would run with the secrets of your
          repository.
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
      key: `${pr.repository}#${pr.number}`,
      url: pullRequestUrl(pr),
      fork: pr.fork,
      status: pullRequestState(pr),
      commit: shortCommit(pr.commit),
      goes: pr.goesAwayAt ? `Goes away ${timeLeft(pr.goesAwayAt)}` : '',
      goesOn: pr.goesAwayAt ? moment(pr.goesAwayAt) : '',
      again: this.store.repositories().includes(pr.repository) ? askAgain(pr) : null,
    })),
  );
  protected readonly none = computed(() => {
    if (!this.store.repositories().length) {
      return 'None can be previewed until a repository of this stack is set up.';
    }
    return this.store.now()!.create
      ? 'The next one opened in these repositories gets its own instance.'
      : 'You can preview one by its number.';
  });
  protected readonly query = computed(() => stackQuery(this.store.stack()?.projectId));
  protected readonly link = instanceLink;
}
