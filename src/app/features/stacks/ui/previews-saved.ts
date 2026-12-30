import { Component, computed, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlStatus } from '../../../ui/primitives/status';
import { previewNotes } from '../data/preview-notes';
import { saysOf } from '../data/notes';
import { SavedSettings, removalText } from '../data/previews-view';
import { Notes } from './notes';
import { NotesInView } from './notes-in-view';
import { Said } from './said';

/** What its first line says already. */
const TOLD: readonly string[] = ['removes_now', 'closed_unknown'];

/** What is left for a person to do once the settings are saved. */
@Component({
  selector: 'app-previews-saved',
  imports: [FlAlert, FlDetails, FlPanel, FlStatus, Notes, NotesInView, Said],
  template: `
    @if (saved().problem; as problem) {
      <fl-alert tone="error" title="The previews need attention">
        <app-said [text]="problem" />
      </fl-alert>
    } @else {
      <div role="status"><fl-status tone="success" label="Saved" /></div>
    }
    @if (removal(); as title) {
      <fl-alert tone="warning" [title]="title" data-testid="saved-removes">
        <fl-details about="on what goes away" [items]="goes()" />
      </fl-alert>
    }
    <app-notes-in-view [notes]="notes()" />
    @if (toMerge().length) {
      <fl-panel title="Merge these pull requests" [flush]="true">
        <ul class="divide-y divide-fl-border-subtle text-fl-body">
          @for (change of toMerge(); track change.component) {
            <li class="flex flex-wrap gap-x-4 px-4 py-2.5" data-testid="to-merge">
              <span class="w-40 font-medium">{{ change.component }}</span>
              <a
                class="fl-link min-w-0 break-all"
                [href]="change.pullRequestUrl"
                target="_blank"
                rel="noopener"
                >{{ change.pullRequestUrl }}</a
              >
            </li>
          }
        </ul>
      </fl-panel>
    }
    @if (leftovers().length) {
      <fl-panel title="Take these out by hand">
        <ul class="flex list-disc flex-col gap-1.5 pl-4 text-fl-body" data-testid="leftovers">
          @for (left of leftovers(); track $index) {
            <li class="break-words">{{ left }}</li>
          }
        </ul>
      </fl-panel>
    }
    <app-notes [notes]="notes().closed" data-testid="saved-notes" />
  `,
  host: { class: 'fl-stack' },
})
export class PreviewsSaved {
  readonly saved = input.required<SavedSettings>();
  /** Null: GitHub does not say which are closed. An API that says nothing of them, and the forks, leave it out. */
  protected readonly removal = computed(() => {
    const { lastBackup = false, removesNow } = this.saved();
    return removesNow === null || removesNow?.length
      ? removalText({ lastBackup, removesNow }).title
      : null;
  });
  protected readonly goes = computed(() => TOLD.flatMap((code) => saysOf(this.saved(), code)));
  protected readonly notes = computed(() => {
    const notes = previewNotes(this.saved(), 'saved');
    if (!this.removal()) return notes;
    return { ...notes, inView: notes.inView.filter(({ code }) => !TOLD.includes(code)) };
  });
  protected readonly toMerge = computed(() => this.saved().changed.filter((c) => c.pullRequestUrl));
  protected readonly leftovers = computed(() =>
    this.saved().changed.flatMap((c) => c.left.map((left) => `${c.component}: ${left}`)),
  );
}
