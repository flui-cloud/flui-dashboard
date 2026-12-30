import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlAlert } from '../../../ui/patterns/alert';
import type { NoticeView } from '../data/stack-view';
import { Said } from './said';

const SHOWN = 2;

@Component({
  selector: 'app-stack-notices',
  imports: [FlAlert, RouterLink, Said],
  template: `
    <fl-alert tone="warning" [title]="title()" data-testid="stack-notices">
      <ul class="flex flex-col gap-1">
        @for (notice of shown(); track $index) {
          <li><app-said [text]="notice.message" /></li>
        }
      </ul>
      <ng-container alertActions>
        @if (canEdit()) {
          <a class="fl-link" [routerLink]="editLink()" [queryParams]="editQuery()">
            Edit components
          </a>
        }
        @if (hidden()) {
          <button type="button" class="fl-link" (click)="all.set(true)">
            Show {{ hidden() }} more
          </button>
        }
      </ng-container>
    </fl-alert>
  `,
})
export class StackNotices {
  readonly notices = input.required<readonly NoticeView[]>();
  readonly mayChange = input(false);
  readonly editLink = input.required<string[]>();
  readonly editQuery = input<Record<string, string>>({});

  protected readonly all = signal(false);
  protected readonly shown = computed(() =>
    this.all() ? this.notices() : this.notices().slice(0, SHOWN),
  );
  protected readonly hidden = computed(() => this.notices().length - this.shown().length);
  protected readonly canEdit = computed(
    () => this.mayChange() && this.notices().some((n) => n.canEdit),
  );
  protected readonly title = computed(() => {
    const n = this.notices().length;
    return n === 1 ? 'One thing to look at' : `${n} things to look at`;
  });
}
