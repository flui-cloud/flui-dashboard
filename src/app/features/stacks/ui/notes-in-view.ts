import { Component, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import type { NotesShown } from '../data/notes';

/** What has to be known now, a line each, with the rest behind it. */
@Component({
  selector: 'app-notes-in-view',
  imports: [FlAlert, FlDetails],
  host: {
    class: 'fl-stack',
    '[class.hidden]': '!notes().inView.length && !notes().unread.length',
  },
  template: `
    @for (note of notes().inView; track $index) {
      <fl-alert tone="warning" [title]="note.title" [attr.data-testid]="'note-' + note.code">
        <fl-details [about]="'on: ' + note.title" [items]="note.says" />
      </fl-alert>
    }
    @if (notes().unread; as unread) {
      @if (unread.length) {
        <fl-alert
          tone="warning"
          [title]="
            (unread.length === 1 ? '1 note' : unread.length + ' notes') + ' to read ' + before()
          "
          data-testid="notes-unread"
        >
          <fl-details label="Read them" [about]="before()" [items]="unread" />
        </fl-alert>
      }
    }
  `,
})
export class NotesInView {
  readonly notes = input.required<NotesShown>();
  /** What they have to be read before. */
  readonly before = input('before you go on');
}
