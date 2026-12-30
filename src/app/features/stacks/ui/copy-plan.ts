import { Component, computed, inject, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlKeyValue, FlKvItem } from '../../../ui/patterns/key-value';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { FlTag } from '../../../ui/primitives/tag';
import { copyNotes, isCutOff } from '../data/copy-notes';
import type { CopyPlan } from '../data/copy-draft';
import { CopyDraftStore } from '../data/copy-draft.store';
import { countsText, needText, roomState } from '../data/copy-plan-view';
import type { ClonePlan, InstancePlan, InstanceWithDataPlan } from '../data/copies.service';
import { saysOf } from '../data/notes';
import { versionText } from '../data/instance-view';
import type { Mark } from '../data/real-data';
import { CopyAnswers } from './copy-answers';
import { Notes } from './notes';
import { NotesGroup } from './notes-group';
import { Said } from './said';

/** What a copy would be: copied, replaced, left empty, refused, with what the API has to say of it. */
@Component({
  selector: 'app-copy-plan',
  imports: [
    CopyAnswers,
    FlAlert,
    FlButton,
    FlDetails,
    FlKeyValue,
    FlKvItem,
    FlPanel,
    FlStatus,
    FlTag,
    Notes,
    NotesGroup,
    Said,
  ],
  template: `
    @let shown = plan();
    @if (blockers().length) {
      <fl-alert tone="error" title="It cannot be made yet" data-testid="copy-blocked">
        <ul class="flex flex-col gap-1">
          @for (blocker of blockers(); track $index) {
            <li><app-said [of]="blocker.of" [text]="blocker.text" /></li>
          }
        </ul>
      </fl-alert>
    }
    @if (unanswered()) {
      <fl-alert
        tone="warning"
        title="Choose what the copy uses outside the stack"
        data-testid="copy-unanswered"
      />
    }
    <app-notes-group [notes]="notes()" before="before you make it" data-testid="copy-dangers" />
    <app-copy-answers />

    <fl-panel title="What is made" [count]="shown.creates.length" [flush]="true">
      <ul class="divide-y divide-fl-border-subtle text-fl-body">
        @for (c of shown.creates; track c.name) {
          <li
            class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5"
            data-testid="copy-component"
          >
            <span class="font-medium [overflow-wrap:anywhere]">{{ c.name }}</span>
            @if (c.from !== 'current') {
              <fl-tag>{{ version(c.from, c.version) }}</fl-tag>
            }
            @if (c.scheduledJobs.length) {
              <fl-tag>Jobs switched off</fl-tag>
            }
            <span class="text-fl-body-sm break-all text-fl-ink-muted sm:ml-auto">{{
              c.addresses.join(', ')
            }}</span>
          </li>
        }
        @for (shared of shown.shares; track shared.name) {
          <li
            class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5"
            data-testid="copy-shares"
          >
            <span class="font-medium [overflow-wrap:anywhere]">{{ shared.name }}</span>
            <fl-status class="fl-status--wrap" [tone]="sharing().tone" [label]="sharing().label" />
            <span class="text-fl-body-sm break-all text-fl-ink-muted sm:ml-auto">{{
              shared.uses
            }}</span>
          </li>
        }
      </ul>
      @if (starts().length || groups().length) {
        <div class="border-t border-fl-border-subtle px-4 py-2">
          <fl-details
            label="What each starts with"
            about="in the copy"
            [items]="starts()"
            data-testid="copy-starts"
          />
          @for (group of groups(); track group.title) {
            <fl-details [label]="group.title" about="variables of the copy">
              <ul class="flex flex-col gap-1">
                @for (v of group.variables; track v.component + v.variable) {
                  <li class="flex flex-wrap items-center gap-2">
                    <span>{{ v.component }}:</span>
                    <span class="fl-mono break-all">{{ v.variable }}</span>
                    @if (group.replaceable) {
                      <button
                        flButton="ghost"
                        size="sm"
                        type="button"
                        [attr.aria-label]="'Use another value for ' + v.variable"
                        (click)="draft.replace(v.component, v.variable)"
                      >
                        Use another value
                      </button>
                    }
                  </li>
                }
              </ul>
            </fl-details>
          }
        </div>
      }
    </fl-panel>

    <fl-panel title="What it takes">
      <fl-key-value class="fl-kv--compact" data-testid="copy-takes">
        <fl-kv-item key="Needs">{{ needs() }}</fl-kv-item>
        @if (room(); as is) {
          <fl-kv-item key="Room"><fl-status [tone]="is.tone" [label]="is.label" /></fl-kv-item>
        }
        @if (counts(); as text) {
          <fl-kv-item key="Instances now">{{ text }}</fl-kv-item>
        }
      </fl-key-value>
    </fl-panel>
    <app-notes label="About the copy" [notes]="notes().closed" data-testid="copy-notes" />
  `,
  host: { class: 'fl-stack' },
})
export class CopyPlanView {
  protected readonly draft = inject(CopyDraftStore);
  readonly plan = input.required<
    CopyPlan & Partial<InstancePlan & ClonePlan & Pick<InstanceWithDataPlan, 'realData'>>
  >();

  protected readonly version = versionText;
  protected readonly notes = computed(() => copyNotes(this.plan()));
  /** Some may be another application chosen in its place: then nothing says that the data is the same. */
  protected readonly sharing = computed((): Mark => {
    const plan = this.plan();
    if (isCutOff(plan)) return { tone: 'neutral', label: 'Not reachable from this copy' };
    return {
      tone: 'warning',
      label: saysOf(plan, 'shares_with_original').length
        ? 'Shared with the original: it can change its data'
        : 'Shared with the original',
    };
  });
  protected readonly needs = computed(() => needText(this.plan().need));
  protected readonly room = computed(() => roomState(this.plan().room));
  protected readonly counts = computed(() => countsText(this.plan()));
  protected readonly starts = computed(() =>
    this.plan().creates.flatMap(({ name, startsWith, scheduledJobs }) => [
      ...(startsWith ? [`${name}: ${startsWith}`] : []),
      ...(scheduledJobs.length
        ? [`${name}: scheduled jobs, switched off: ${scheduledJobs.join(', ')}`]
        : []),
    ]),
  );

  protected readonly blockers = computed(() => {
    const { refused, realData, taken, blocked } = this.plan();
    return [
      ...[...refused, ...(realData?.refused ?? [])].map(({ component, field, reason }) => ({
        of: [component, field].filter(Boolean).join(', '),
        text: reason,
      })),
      ...taken.map((name) => ({ of: '', text: `The name ${name} is already taken.` })),
      ...blocked.map(({ message }) => ({ of: '', text: message })),
    ];
  });
  protected readonly unanswered = computed(() => this.plan().toConfirm.some((c) => c.required));

  protected readonly groups = computed(() => {
    const { generated, copiedAsIs, afterAddress, kind } = this.plan();
    return [
      { title: 'New passwords and keys', variables: generated, replaceable: false },
      { title: 'Values of the original', variables: copiedAsIs, replaceable: true },
      {
        title: kind === 'clone' ? 'Empty until you fill them in' : 'Filled in with its address',
        variables: afterAddress,
        replaceable: false,
      },
    ]
      .filter((group) => group.variables.length)
      .map((group) => ({ ...group, title: `${group.title} (${group.variables.length})` }));
  });
}
