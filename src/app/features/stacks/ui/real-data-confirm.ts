import { Component, computed, inject, input, output } from '@angular/core';
import { FlDetails } from '../../../ui/patterns/details';
import { FlField } from '../../../ui/patterns/field';
import { losesItsData } from '../data/copy-notes';
import type { RealDataPlan } from '../data/real-data';
import { RealDataDraft, ToSay, toSay } from '../data/real-data-draft';
import { StopOriginal } from './stop-original';

interface Words {
  readonly says: (of: string) => string;
  /** The rest of it, for who asks. */
  readonly more?: string;
}

const WORDS: Partial<Record<string, Words>> = {
  messages: {
    says: (of) => `Copy the messages of ${of}: the copy may send emails and charge people again`,
    more: 'It does again the work that waits in them, and calls other services for it too.',
  },
  secrets: { says: (of) => `Copy every secret in ${of}: whoever may use the copy can read them` },
  approximate: {
    says: (of) => `Copy the files of ${of} while they are in use: they may not match its database`,
    more: 'They are not all of the same moment. One that is renamed or moved meanwhile may be in the copy twice.',
  },
  'as-it-is': {
    says: (of) =>
      `Copy the data of ${of} as it is: whoever may use the copy can read names and addresses of people`,
  },
  unchecked: {
    says: (of) => `Try the backup of ${of}: if it does not fit, the copy is left without this data`,
  },
};

/** Said by a person before data of people goes to another place. */
@Component({
  selector: 'app-real-data-confirm',
  imports: [FlDetails, FlField, StopOriginal],
  template: `
    <app-stop-original [plan]="plan()" [disabled]="disabled()" (changed)="changed.emit()" />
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
      @if (moreOf(one); as more) {
        <fl-details class="-mt-3 ml-6" [about]="'on ' + one.of" [items]="[more]" />
      }
    }
    <fl-field
      [label]="'Type ' + plan().confirm + ' to copy its real data' + losing()"
      for="real-data-confirm"
    >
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
  /** The copy is there already. */
  readonly there = input(false);
  readonly disabled = input(false);
  readonly changed = output<void>();
  protected readonly losing = computed(() =>
    this.there() && losesItsData(this.plan()) ? ' and lose what is in this copy now' : '',
  );
  protected readonly toSay = computed(() => toSay(this.plan(), this.draft.stops(this.plan())));

  protected wording({ kind, of }: ToSay): string {
    return WORDS[kind]?.says(of) ?? `Copy the data of ${of}, its ${kind} included`;
  }

  protected moreOf({ kind }: ToSay): string | undefined {
    return WORDS[kind]?.more;
  }
}
