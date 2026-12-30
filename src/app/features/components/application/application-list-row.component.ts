import { Component, input, output } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideChevronRight } from '@ng-icons/lucide';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { Tone, statusToneOf } from '../dashboard/home-state';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import { FlTag } from '../../../ui/primitives/tag';
import { FlUsageBar } from '../../../ui/patterns/usage-bar';
import { ListRow } from './applications-list-rows';

@Component({
  selector: 'tr[app-application-list-row]',
  imports: [FlButton, FlIcon, FlStatus, FlTag, FlUsageBar],
  providers: [provideIcons({ lucideChevronDown, lucideChevronRight })],
  host: {
    '[attr.data-testid]': "'app-row-' + row().id",
    '[class.is-attention]': "row().tone === 'danger'",
    '(click)': 'open.emit(row().id)',
  },
  template: `
    @let r = row();
    <td class="whitespace-normal" [class.fl-cell-nested]="nested()">
      <div class="fl-cell-name flex flex-col gap-0.5">
        <div class="flex flex-wrap items-center gap-1.5">
          @if (r.children.length) {
            <button
              flButton="ghost"
              size="sm"
              type="button"
              [iconOnly]="true"
              [attr.aria-expanded]="expanded()"
              [attr.aria-label]="
                (expanded() ? 'Hide the components of ' : 'Show the components of ') + r.name
              "
              (click)="$event.stopPropagation(); toggled.emit(r.id)"
              data-testid="app-row-toggle"
            >
              <fl-icon [name]="expanded() ? 'lucideChevronDown' : 'lucideChevronRight'" />
            </button>
          }
          <button
            type="button"
            class="fl-link text-left"
            (click)="$event.stopPropagation(); open.emit(r.id)"
          >
            {{ r.name }}
          </button>
          @if (r.bundle) {
            <fl-tag>{{ r.bundle }}</fl-tag>
          }
          @if (r.tool) {
            <fl-tag data-testid="app-row-tool">tool</fl-tag>
          }
          @if (r.partOf; as bundle) {
            <span class="text-fl-caption text-fl-ink-muted" data-testid="app-row-part-of">
              part of
              <button
                type="button"
                class="fl-link"
                (click)="$event.stopPropagation(); open.emit(bundle.id)"
              >
                {{ bundle.name }}
              </button>
            </span>
          }
        </div>
        @if (r.realData; as mark) {
          <fl-status [tone]="mark.tone" [label]="mark.label" data-testid="app-row-real-data" />
        }
        @if (r.subtitle.href) {
          <a
            [href]="r.subtitle.href"
            target="_blank"
            rel="noopener noreferrer"
            class="fl-mono truncate text-fl-ink-muted hover:text-fl-accent"
            data-testid="app-row-endpoint"
            (click)="$event.stopPropagation()"
            >{{ r.subtitle.text }}</a
          >
        } @else {
          <span
            class="fl-mono truncate text-fl-ink-muted"
            [title]="r.subtitle.text"
            data-testid="app-row-subtitle"
            >{{ r.subtitle.text }}</span
          >
        }
      </div>
    </td>
    <td><fl-status [tone]="tone(r.tone)" [label]="r.statusLabel" /></td>
    <td [title]="r.cluster.provider">
      <span class="fl-cell-clip">{{ r.cluster.name }}</span>
    </td>
    <td>{{ r.project?.name ?? '—' }}</td>
    <td class="is-num" [title]="r.ready.title" data-testid="app-row-ready">{{ r.ready.text }}</td>
    <td data-testid="app-row-origin">{{ r.origin }}</td>
    <td [title]="r.usageTitle" data-testid="app-row-usage">
      @if (r.cpu === null && r.memory === null) {
        <span class="text-fl-ink-muted">—</span>
      } @else {
        <div class="flex flex-col gap-2">
          <fl-usage-bar [percent]="bar(r.cpu)" aside="CPU" [label]="r.name + ' CPU of the limit'" />
          <fl-usage-bar
            [percent]="bar(r.memory)"
            aside="Memory"
            [label]="r.name + ' memory of the limit'"
          />
        </div>
      }
    </td>
    <td [title]="r.backup.title" data-testid="app-row-backup">
      @if (r.backup.label === '—') {
        <span class="text-fl-ink-muted">—</span>
      } @else {
        <fl-status [tone]="tone(r.backup.tone)" [label]="r.backup.label" />
      }
    </td>
    <td class="is-num" [title]="r.released.title">{{ r.released.text }}</td>
  `,
})
export class ApplicationListRowComponent {
  readonly row = input.required<ListRow>();
  readonly nested = input(false);
  readonly expanded = input(false);
  readonly open = output<string>();
  readonly toggled = output<string>();

  protected tone(tone: Tone): StatusTone {
    return statusToneOf(tone);
  }

  protected bar(v: number | null): number {
    if (v == null) return 0;
    return Math.min(100, Math.max(0, v));
  }
}
