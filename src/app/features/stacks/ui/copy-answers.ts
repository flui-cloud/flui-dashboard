import { Component, inject } from '@angular/core';
import { FlDetails } from '../../../ui/patterns/details';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import { Answer, Ask, askKey } from '../data/copy-draft';
import { CopyDraftStore } from '../data/copy-draft.store';

/** The values and the choices only a person can give. A value is never shown. */
@Component({
  selector: 'app-copy-answers',
  imports: [FlDetails, FlField, FlPanel],
  template: `
    @if (draft.asks().length) {
      <fl-panel title="Values for the copy" [count]="draft.asks().length">
        <div class="grid gap-4 md:grid-cols-2">
          @for (ask of draft.asks(); track key(ask); let i = $index) {
            @let answer = draft.answerTo(ask);
            <fl-field
              [label]="ask.component + ': ' + ask.name"
              [for]="'copy-value-' + i"
              [hint]="ask.kind === 'needed' ? undefined : ask.reason"
              data-testid="copy-ask"
            >
              @if (ask.kind === 'outside') {
                <span class="fl-select-wrap">
                  <select class="fl-select" [id]="'copy-value-' + i" (change)="choose(ask, $event)">
                    <option value="" [selected]="!answer.use">
                      {{ ask.required ? 'Choose' : ask.takesValue ? 'Leave it out' : 'Not now' }}
                    </option>
                    <option value="source" [selected]="answer.use === 'source'">
                      The same as the original
                    </option>
                    @if (ask.takesValue) {
                      <option value="value" [selected]="answer.use === 'value'">
                        Another value
                      </option>
                    }
                  </select>
                </span>
              }
              @if (ask.kind !== 'outside' || answer.use === 'value') {
                <div class="fl-input">
                  <input
                    type="password"
                    autocomplete="new-password"
                    [id]="ask.kind === 'outside' ? 'copy-other-' + i : 'copy-value-' + i"
                    [attr.aria-label]="'Value of ' + ask.name"
                    [value]="answer.value"
                    (change)="write(ask, $event)"
                  />
                </div>
              }
              @if (ask.kind === 'needed') {
                <fl-details
                  label="Not copied from the original"
                  [about]="ask.name"
                  [items]="[ask.reason]"
                />
              }
            </fl-field>
          }
        </div>
      </fl-panel>
    }
  `,
  host: { class: 'fl-stack', '[class.hidden]': '!draft.asks().length' },
})
export class CopyAnswers {
  protected readonly draft = inject(CopyDraftStore);
  protected readonly key = askKey;

  protected choose(ask: Ask, event: Event): void {
    const use = (event.target as HTMLSelectElement).value as Answer['use'];
    this.draft.answer(ask, { use, value: '' });
  }

  protected write(ask: Ask, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.draft.answer(ask, { use: value || ask.kind === 'outside' ? 'value' : '', value });
  }
}
