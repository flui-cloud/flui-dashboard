import { Component, computed, inject, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import type { CopyPlan } from '../data/copy-draft';
import { CopyDraftStore } from '../data/copy-draft.store';
import { countsText, needText, networkNote, roomText } from '../data/copy-plan-view';
import type { ClonePlan, InstancePlan, InstanceWithDataPlan } from '../data/copies.service';
import { openToAnybody } from '../data/instance-network';
import { versionText } from '../data/instance-view';
import { CopyAnswers } from './copy-answers';

/** What a copy would be: copied, replaced, left empty, refused, with what the API has to say of it. */
@Component({
  selector: 'app-copy-plan',
  imports: [CopyAnswers, FlAlert, FlButton, FlPanel, FlTable],
  template: `
    @let shown = plan();
    @if (blockers().length) {
      <fl-alert
        [tone]="onlyAnswers() ? 'warning' : 'error'"
        title="It cannot be made yet"
        data-testid="copy-blocked"
      >
        <ul class="flex list-disc flex-col gap-1 pl-4 [overflow-wrap:anywhere]">
          @for (blocker of blockers(); track $index) {
            <li>{{ blocker }}</li>
          }
        </ul>
      </fl-alert>
    }
    @if (network(); as note) {
      <fl-alert tone="warning" title="The copy and the original can reach each other">{{
        note
      }}</fl-alert>
    }
    <app-copy-answers />

    <fl-panel title="Copied" [count]="shown.creates.length" [flush]="true">
      <div class="fl-table-wrap">
        <table flTable>
          <thead>
            <tr>
              <th scope="col">Component</th>
              <th scope="col">Version</th>
              <th scope="col" class="min-w-48">Starts with</th>
              <th scope="col">Address</th>
            </tr>
          </thead>
          <tbody>
            @for (c of shown.creates; track c.name) {
              <tr data-testid="copy-component">
                <th scope="row">{{ c.name }}</th>
                <td class="whitespace-normal">{{ version(c.from, c.version) }}</td>
                <td class="whitespace-normal">
                  @if (c.startsWith) {
                    <div>{{ c.startsWith }}</div>
                  }
                  @if (c.scheduledJobs.length) {
                    <div>Scheduled jobs, switched off ({{ c.scheduledJobs.join(', ') }})</div>
                  }
                  @if (!c.startsWith && !c.scheduledJobs.length) {
                    —
                  }
                </td>
                <td class="break-all whitespace-normal">{{ c.addresses.join(', ') || '—' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (open(); as said) {
        <p
          class="border-t border-fl-border-subtle px-4 py-2.5 text-fl-body-sm"
          data-testid="open-to-anybody"
        >
          {{ said }}
        </p>
      }
    </fl-panel>

    @if (hasChanges()) {
      <fl-panel title="Variables and shared services" [flush]="true">
        <div class="divide-y divide-fl-border-subtle text-fl-body">
          @for (shared of shown.shares; track shared.name) {
            <p class="px-4 py-2.5" data-testid="copy-shares">
              <span class="font-medium">{{ shared.name }}</span>: used together with the original
              ({{ shared.uses }})
            </p>
          }
          @for (group of groups(); track group.title) {
            <details class="px-4 py-2.5">
              <summary class="cursor-pointer">{{ group.title }}</summary>
              <ul class="mt-2 flex flex-col gap-1 pl-4">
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
            </details>
          }
        </div>
      </fl-panel>
    }

    <fl-panel title="Good to know">
      <ul
        class="flex list-disc flex-col gap-1.5 pl-4 text-fl-body-sm select-text [overflow-wrap:anywhere]"
        data-testid="copy-notes"
      >
        <li>{{ needs() }}</li>
        @if (counts(); as text) {
          <li>{{ text }}</li>
        }
        @for (note of notes(); track $index) {
          <li>{{ note }}</li>
        }
      </ul>
    </fl-panel>
  `,
  host: { class: 'fl-stack' },
})
export class CopyPlanView {
  protected readonly draft = inject(CopyDraftStore);
  readonly plan = input.required<
    CopyPlan & Partial<InstancePlan & ClonePlan & Pick<InstanceWithDataPlan, 'realData'>>
  >();

  protected readonly version = versionText;
  protected readonly open = computed(() => openToAnybody(this.plan()));
  protected readonly network = computed(() => networkNote(this.plan()));
  protected readonly notes = computed(() =>
    this.plan().notes.filter((note) => note !== this.network() && !this.open()?.includes(note)),
  );
  protected readonly needs = computed(() =>
    [needText(this.plan().need), roomText(this.plan().room)].filter(Boolean).join(' '),
  );
  protected readonly counts = computed(() => countsText(this.plan()));

  protected readonly blockers = computed(() => {
    const plan = this.plan();
    const refused = [...plan.refused, ...(plan.realData?.refused ?? [])].map(
      (r) => `${r.component}${r.field ? `, ${r.field}` : ''}: ${r.reason}`,
    );
    return [
      ...refused,
      ...plan.taken.map((name) => `The name ${name} is already taken.`),
      ...plan.blocked.map((b) => b.message),
      ...(plan.toConfirm.some((c) => c.required)
        ? ['Something points outside the stack and has to be answered first.']
        : []),
    ];
  });

  protected readonly onlyAnswers = computed(() => {
    const { refused, taken, blocked, realData } = this.plan();
    return !refused.length && !realData?.refused.length && !taken.length && !blocked.length;
  });

  protected readonly groups = computed(() => {
    const { generated, copiedAsIs, afterAddress } = this.plan();
    return [
      { title: 'Passwords and keys made anew', variables: generated, replaceable: false },
      { title: 'Same value as the original', variables: copiedAsIs, replaceable: true },
      { title: 'Filled in with its own address', variables: afterAddress, replaceable: false },
    ]
      .filter((group) => group.variables.length)
      .map((group) => ({ ...group, title: `${group.title} (${group.variables.length})` }));
  });
  protected readonly hasChanges = computed(
    () => this.groups().length > 0 || this.plan().shares.length > 0,
  );
}
