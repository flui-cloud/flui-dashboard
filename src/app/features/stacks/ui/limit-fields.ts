import { Component, computed, input, output } from '@angular/core';
import { FlField } from '../../../ui/patterns/field';
import { LimitField, LimitKey, LimitTexts, limitProblem } from '../data/instance-limits';

type Ranges = Partial<Record<LimitKey, { min: number; max: number }>>;

/** The limits of temporary instances as they are typed, for the installation and for one project. */
@Component({
  selector: 'app-limit-fields',
  imports: [FlField],
  template: `
    <fieldset class="fl-fieldset">
      <legend>{{ title() }}</legend>
      <div class="grid gap-4 sm:grid-cols-2" [class.lg:grid-cols-4]="!narrow()">
        @for (field of shown(); track field.key) {
          <fl-field
            [label]="field.label"
            [for]="'limit-' + field.key"
            [hint]="field.hint"
            [error]="field.problem"
          >
            <div class="fl-input">
              <input
                type="text"
                inputmode="decimal"
                autocomplete="off"
                [id]="'limit-' + field.key"
                [value]="texts()[field.key]"
                [placeholder]="field.placeholder"
                [disabled]="disabled()"
                (input)="typed.emit({ key: field.key, text: $any($event.target).value })"
              />
            </div>
          </fl-field>
        }
      </div>
    </fieldset>
  `,
})
export class LimitFields {
  readonly title = input.required<string>();
  readonly fields = input.required<readonly LimitField[]>();
  readonly texts = input.required<LimitTexts>();
  readonly ranges = input<Ranges | null>(null);
  readonly hints = input<Partial<Record<LimitKey, string>>>({});
  readonly placeholders = input<Partial<Record<LimitKey, string>>>({});
  readonly mayBeEmpty = input(false);
  readonly narrow = input(false);
  readonly disabled = input(false);
  readonly typed = output<{ key: LimitKey; text: string }>();

  protected readonly shown = computed(() =>
    this.fields().map((field) => ({
      key: field.key,
      label: field.unit ? `${field.label} (${field.unit})` : field.label,
      hint: this.hints()[field.key],
      placeholder: this.placeholders()[field.key] || (field.unset ?? ''),
      problem: limitProblem(
        this.texts()[field.key],
        field,
        this.ranges()?.[field.key] ?? null,
        this.mayBeEmpty(),
      ),
    })),
  );
}
