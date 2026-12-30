import { Component, computed, input, signal } from '@angular/core';
import { LogSourceCountDto } from '../../../core/api/model/logSourceCountDto';
import { sourceGroups, sourceKey } from '../../model/log.models';
import { LogBook } from '../../service/log-book';

/** Whose lines to show, and who has something wrong in them. */
@Component({
  selector: 'app-log-sources',
  host: { class: 'fl-logsources', role: 'group', 'aria-label': 'Whose lines' },
  template: `
    @for (group of groups(); track group.label) {
      <h2>{{ group.label }}</h2>
      @for (source of open() ? all(group) : group.items; track key(source)) {
        <div class="fl-logsources__one">
          <label>
            <input
              type="checkbox"
              [checked]="book().isPicked(key(source))"
              (change)="book().toggle(key(source))"
              data-testid="log-source"
            />
            <span class="fl-logsources__name" [title]="source.name">{{ source.name }}</span>
            @if (source.errors) {
              <span class="is-bad"
                >{{ short(source.errors) }}<span class="fl-sr"> errors</span></span
              >
            } @else if (source.warnings) {
              <span class="is-warn"
                >{{ short(source.warnings) }}<span class="fl-sr"> warnings</span></span
              >
            }
          </label>
          <button
            type="button"
            [attr.aria-label]="'Only ' + source.name"
            (click)="book().only(key(source))"
          >
            Only
          </button>
        </div>
      }
    }
    @if (quiet(); as n) {
      <button type="button" class="fl-link fl-logsources__more" (click)="open.set(!open())">
        {{ open() ? 'Hide the silent ones' : n + ' more wrote nothing' }}
      </button>
    }
    @if (book().picks()) {
      <button
        type="button"
        class="fl-link fl-logsources__more"
        (click)="book().pick(null)"
        data-testid="log-everyone"
      >
        Show everything
      </button>
    }
    @if (groups().length) {
      <h2>Also show</h2>
      <div class="fl-logsources__one">
        <label>
          <input
            type="checkbox"
            [checked]="book().withEvents()"
            (change)="book().withEvents.set(!book().withEvents())"
          />
          <span class="fl-logsources__name">Problems and changes</span>
        </label>
      </div>
    }
  `,
})
export class LogSourcesComponent {
  readonly book = input.required<LogBook>();
  protected readonly open = signal(false);
  protected readonly key = sourceKey;
  protected readonly groups = computed(() => sourceGroups(this.book().sources()));
  protected readonly quiet = computed(() =>
    this.groups().reduce((n, group) => n + group.quiet.length, 0),
  );
  protected readonly all = (group: ReturnType<typeof sourceGroups>[number]) => [
    ...group.items,
    ...group.quiet,
  ];
  protected readonly short = (n: LogSourceCountDto['errors']) =>
    n < 1_000 ? `${n}` : `${Math.floor(n / 1_000)}k`;
}
