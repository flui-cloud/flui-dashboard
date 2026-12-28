import { Component, computed, inject, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { NOT_SEPARATE, mayReachOriginal } from '../data/copy-plan-view';
import type { RealDataPlan } from '../data/real-data';
import { RealDataDraft, ToSay, toSay } from '../data/real-data-draft';
import { StopOriginal } from './stop-original';

const WORDS: Partial<Record<string, (of: string) => string>> = {
  messages: (of) =>
    `Copy the messages of ${of}. The copy may do again the work that waits in them: send email, charge people, call other services.`,
  secrets: (of) =>
    `Copy every secret in ${of}. Whoever may use the copy can read them, and open what they open.`,
  approximate: (of) =>
    `Copy the files of ${of} while it goes on using them. They are not all of the same moment, and may not match what its database says. One that is renamed or moved meanwhile may be in the copy twice.`,
  'as-it-is': (of) =>
    `Copy the data of ${of} as it is, names and addresses of people included. Whoever may use the copy can read it.`,
  unchecked: (of) =>
    `Try the backup of ${of}, although nobody can tell whether it fits before it is loaded. If it does not, the copy is left without this data.`,
};

/** Said by a person before data of people goes to another place. */
@Component({
  selector: 'app-real-data-confirm',
  imports: [FlAlert, FlField, StopOriginal],
  template: `
    @if (permanent()) {
      <fl-alert tone="warning" title="Nothing keeps the copy apart" data-testid="not-apart">
        @if (reaches()) {
          {{ notSeparate }}
        }
        Once it runs, it can send email, take payments and call other services with this data.
      </fl-alert>
    }
    <app-stop-original [plan]="plan()" [disabled]="disabled()" />
    @for (one of toSay(); track one.id) {
      <label class="fl-check items-start">
        <input
          type="checkbox"
          [checked]="draft.says(one.id)"
          [disabled]="disabled()"
          (change)="draft.say(one.id, $any($event.target).checked)"
          [attr.data-testid]="'accept-' + one.kind"
        />
        <span>{{ wording(one) }}</span>
      </label>
    }
    <fl-field [label]="'Type ' + plan().confirm + ' to copy its real data'" for="real-data-confirm">
      <span class="fl-input md:max-w-md">
        <input
          id="real-data-confirm"
          autocomplete="off"
          spellcheck="false"
          [disabled]="disabled()"
          [value]="draft.typed()"
          (input)="draft.typed.set($any($event.target).value)"
        />
      </span>
    </fl-field>
  `,
  host: { class: 'flex flex-col gap-4' },
})
export class RealDataConfirm {
  protected readonly draft = inject(RealDataDraft);
  readonly plan = input.required<RealDataPlan>();
  /** A stack of its own once it runs, unlike a temporary instance. */
  readonly permanent = input(false);
  readonly reachesOriginal = input<boolean | null>();
  readonly disabled = input(false);
  protected readonly notSeparate = NOT_SEPARATE;
  protected readonly reaches = computed(() => mayReachOriginal(this.reachesOriginal()));
  protected readonly toSay = computed(() => toSay(this.plan(), this.draft.stops(this.plan())));

  protected wording({ kind, of }: ToSay): string {
    return WORDS[kind]?.(of) ?? `Copy the data of ${of}, its ${kind} included.`;
  }
}
