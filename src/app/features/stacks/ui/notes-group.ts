import { Component, computed, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import type { NotesShown } from '../data/notes';

/** What has to be known of one thing, in one place: a short line each, and all the texts once behind. */
@Component({
  selector: 'app-notes-group',
  imports: [FlAlert, FlDetails],
  host: { class: 'block empty:hidden' },
  template: `
    @let shown = notes();
    @if (lines().length || shown.unread.length) {
      <fl-alert [tone]="isDanger() ? 'warning' : 'info'" [title]="title()" announces="title">
        <ul class="flex list-disc flex-col gap-0.5 pl-4 [overflow-wrap:anywhere]">
          @for (note of lines(); track $index) {
            <li [attr.data-testid]="'note-' + note.code">{{ note.title }}</li>
          }
        </ul>
        <fl-details [about]="'on: ' + title()" [items]="says()" />
        <fl-details label="Read them" [about]="before()" [items]="shown.unread" />
      </fl-alert>
    }
  `,
})
export class NotesGroup {
  readonly notes = input.required<NotesShown>();
  /** What they have to be known before. */
  readonly before = input.required<string>();

  protected readonly lines = computed(() => [...this.notes().inView, ...this.notes().toDo]);
  protected readonly says = computed(() => this.lines().flatMap((note) => note.says));
  protected readonly isDanger = computed(
    () => !!(this.notes().inView.length || this.notes().unread.length),
  );
  protected readonly title = computed(() => {
    const { length } = this.notes().unread;
    if (!length) return `To know ${this.before()}`;
    return `${length} ${length === 1 ? 'note' : 'notes'} to read ${this.before()}`;
  });
}
