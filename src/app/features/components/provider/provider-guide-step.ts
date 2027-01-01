import { Component, computed, input, linkedSignal } from '@angular/core';
import { FlButton } from '../../../ui/primitives/button';
import { FlTag } from '../../../ui/primitives/tag';
import { GuideStep, describes, partsOf } from './connection-guide';
import { ProviderGuidePaste } from './provider-guide-paste';

/** One page of the provider's console: what to press there, and what it looks like. */
@Component({
  selector: 'app-provider-guide-step',
  imports: [FlButton, FlTag, ProviderGuidePaste],
  host: { class: 'flex flex-col gap-6' },
  template: `
    <p class="text-fl-body-sm text-fl-ink-secondary">{{ step().why }}</p>
    <div class="flex flex-col gap-6 lg:flex-row">
      <ol class="flex flex-1 flex-col gap-4 text-fl-body-sm">
        @for (action of actions(); track $index) {
          <li class="flex items-start gap-3">
            <span class="fl-step__num" aria-hidden="true">{{ $index + 1 }}</span>
            <span class="flex min-w-0 flex-col items-start gap-2 pt-0.5">
              <span>
                @for (part of action.parts; track $index) {
                  <span [class.font-semibold]="part.bold">{{ part.text }}</span>
                }
              </span>
              @if (action.paste; as text) {
                <app-provider-guide-paste [text]="text" />
              }
              @if (action.link; as link) {
                <a flButton [href]="link.url" target="_blank" rel="noopener">{{ link.label }}</a>
              }
            </span>
          </li>
        }
      </ol>
      @if (step().shows; as shows) {
        <button
          flButton
          type="button"
          class="lg:hidden"
          [attr.aria-expanded]="open()"
          (click)="open.set(!open())"
        >
          {{ open() ? 'Hide the drawing' : 'Show where it is' }}
        </button>
        <div
          class="drawing flex-1 self-start lg:block"
          [class.hidden]="!open()"
          role="img"
          [attr.aria-label]="description()"
        >
          <div class="drawing__where">{{ shows.where }}</div>
          @for (row of shows.rows; track $index) {
            <div class="drawing__row" [class.is-wanted]="row.mark === 'copy'">
              <span>{{ row.name }}</span>
              @if (row.mark === 'not') {
                <fl-tag>Not this one</fl-tag>
              } @else if (row.value) {
                <span class="fl-mono">{{ row.value }}</span>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .drawing {
      width: 100%;
      overflow: hidden;
      border: 1px solid var(--fl-border);
      border-radius: var(--fl-radius-lg);
      font-size: 12px;
    }
    .drawing__where,
    .drawing__row {
      padding: 9px 12px;
      border-bottom: 1px solid var(--fl-border-subtle);
      color: var(--fl-ink-muted);
    }
    .drawing__where {
      background: var(--fl-surface-subtle);
      border-color: var(--fl-border);
    }
    .drawing__row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 12px;
    }
    .drawing__row:last-child {
      border-bottom: 0;
    }
    .drawing__row.is-wanted {
      background: var(--fl-accent-soft);
      outline: 1px solid var(--fl-accent);
      outline-offset: -1px;
      border-radius: var(--fl-radius-sm);
      color: var(--fl-ink);
      font-weight: 600;
    }
    .drawing__row .fl-mono {
      font-weight: 400;
      overflow-wrap: anywhere;
    }
  `,
})
export class ProviderGuideStep {
  readonly step = input.required<GuideStep>();

  protected readonly open = linkedSignal({ source: this.step, computation: () => false });
  protected readonly actions = computed(() =>
    this.step().do.map(({ text, paste, link }) => ({ parts: partsOf(text), paste, link })),
  );
  protected readonly description = computed(() => {
    const shows = this.step().shows;
    return shows ? describes(shows) : null;
  });
}
