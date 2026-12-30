import { Component, computed, inject } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlStatus } from '../../../ui/primitives/status';
import { CopiedStackStore } from '../data/copied-stack.store';
import { isOn } from '../data/previews-draft';
import type { GoneNow } from '../data/previews.service';
import { PreviewsDraftStore } from '../data/previews-draft.store';
import { saysOf } from '../data/notes';
import { previewNotes } from '../data/preview-notes';
import { backupStates, removalText } from '../data/previews-view';
import { Notes } from './notes';
import { NotesInView } from './notes-in-view';
import { PreviewRules } from './preview-rules';
import { Said } from './said';
import { WorkflowChanges } from './workflow-changes';

/** What saving would do, before anything is touched. */
@Component({
  selector: 'app-previews-plan',
  imports: [
    FlAlert,
    FlDetails,
    FlPanel,
    FlStatus,
    Notes,
    NotesInView,
    PreviewRules,
    Said,
    WorkflowChanges,
  ],
  template: `
    @let plan = store.plan()!;
    @if (plan.blocked.length) {
      <fl-alert tone="error" title="It cannot be saved like this" data-testid="previews-blocked">
        @for (blocked of plan.blocked; track $index) {
          <app-said [text]="blocked.message" />
        }
      </fl-alert>
    }
    @if (store.removesOthers() !== null) {
      <fl-alert
        tone="warning"
        title="Not saved: what goes away has changed. Look again."
        data-testid="previews-changed"
      >
        <fl-details
          about="on what has changed"
          [items]="store.removesOthers() ? [store.removesOthers()!] : []"
        />
      </fl-alert>
    }
    @if (store.removesNow()) {
      <fl-alert tone="warning" [title]="removal().title" data-testid="previews-remove">
        @if (plan.removesNow) {
          Pull request closed{{ store.letsEndedGo() ? ', or past their end' : '' }}.
          <ul class="mt-1 flex flex-col gap-2 [overflow-wrap:anywhere]">
            @for (gone of plan.removesNow; track $index) {
              <li>
                <span class="flex flex-wrap items-center gap-x-3">
                  <span class="font-medium">{{ gone.name ?? 'Not visible to you' }}</span>
                  @if (backups()?.[$index]; as backup) {
                    <fl-status [tone]="backup.tone" [label]="backup.label" />
                  }
                </span>
                <span class="block text-fl-body-sm">{{ gone.repository }} #{{ gone.number }}</span>
                <fl-details
                  label="Why"
                  [about]="'of ' + (gone.name ?? gone.repository) + ', #' + gone.number"
                  [items]="whyOf(gone)"
                />
              </li>
            }
          </ul>
        } @else {
          GitHub does not say which pull requests are closed.
          <fl-details
            [label]="plan.noted ? 'Which ones' : 'Read the notes before saving'"
            [about]="plan.noted ? 'may go away' : ''"
            [items]="unknown()"
          />
        }
      </fl-alert>
    }
    @if (plan.copiedAsIs.length; as count) {
      <fl-alert
        tone="warning"
        [title]="
          'Whoever opens a pull request can read ' +
          count +
          (count === 1 ? ' value' : ' values') +
          ' of this stack'
        "
        data-testid="previews-readable"
      >
        <fl-details label="Which" about="values can be read" [items]="readable()">
          @for (says of remedy(); track $index) {
            <p class="mt-1.5">{{ says }}</p>
          }
        </fl-details>
      </fl-alert>
    }
    @if (opens()) {
      <fl-alert
        tone="warning"
        title="Anybody with its address can open an instance, without signing in"
        data-testid="previews-open"
      />
    }
    <app-notes-in-view [notes]="notes()" before="before saving" />
    <fl-panel title="What Flui will do">
      @if (on()) {
        <app-preview-rules [settings]="plan" data-testid="plan-on" />
      } @else {
        <p class="text-fl-body" data-testid="plan-off">
          Nothing. {{ store.removesNow() ? 'The other instances' : 'Instances' }} stay until their
          end or until somebody removes them.
        </p>
      }
    </fl-panel>
    @for (group of repositories(); track group.title) {
      <app-workflow-changes [title]="group.title" [changes]="group.changes" />
    }
    @if (without().length) {
      <fl-panel title="Values the instances go without" [count]="without().length">
        <ul class="flex flex-col gap-1.5 text-fl-body" data-testid="previews-without">
          @for (item of without(); track $index) {
            <li class="flex flex-wrap items-center justify-between gap-x-3">
              <span>
                {{ item.component }}: <span class="fl-mono break-all">{{ item.name }}</span>
              </span>
              <span class="text-fl-body-sm text-fl-ink-muted">{{ item.kind }}</span>
            </li>
          }
        </ul>
        @if (reasons().length) {
          <fl-details class="mt-2" label="Why" about="values are missing" [items]="reasons()" />
        }
      </fl-panel>
    }
    @if (off().length) {
      <fl-panel title="Stay switched off" [count]="off().length">
        <ul class="flex flex-col gap-1.5 text-fl-body" data-testid="previews-off">
          @for (item of off(); track $index) {
            <li class="[overflow-wrap:anywhere]">{{ item }}</li>
          }
        </ul>
      </fl-panel>
    }
    <app-notes [notes]="notes().closed" data-testid="previews-notes" />
  `,
  host: { class: 'fl-stack' },
})
export class PreviewsPlanView {
  protected readonly store = inject(PreviewsDraftStore);
  private readonly source = inject(CopiedStackStore);

  protected readonly on = computed(() => isOn(this.store.plan()!));
  protected readonly removal = computed(() => removalText(this.store.plan()!));
  protected readonly backups = computed(() => backupStates(this.store.plan()!));
  protected readonly whyOf = ({ backedUp, notBackedUpBecause }: GoneNow): string[] => {
    if (!this.backups()) return [];
    if (backedUp === null) return ['You may not see this instance.'];
    return notBackedUpBecause ? [notBackedUpBecause] : [];
  };
  protected readonly readable = computed(() =>
    this.store.plan()!.copiedAsIs.map((v) => `${v.component}: ${v.variable}`),
  );
  protected readonly notes = computed(() => {
    const plan = this.store.plan()!;
    const notes = previewNotes(plan, 'plan');
    return plan.removesNow === null ? { ...notes, unread: [] } : notes;
  });
  /** Of an older API, all it says: which may go is somewhere in it. */
  protected readonly unknown = computed(() => {
    const plan = this.store.plan()!;
    return plan.noted ? saysOf(plan, 'closed_unknown') : plan.notes;
  });
  protected readonly remedy = computed(() => saysOf(this.store.plan()!, 'values_readable'));
  /** For an older API, which gives its notes no code. Those that share something with the original ask for a sign-in all the same. */
  protected readonly opens = computed(() => {
    const [stack, plan] = [this.source.stack(), this.store.plan()!];
    return (
      !plan.noted &&
      (plan.create || plan.recreate) &&
      stack?.instanceDefaults?.signIn === false &&
      !stack.sharedDependencies.length
    );
  });
  protected readonly repositories = computed(() => {
    const { adds, takesAway } = this.store.plan()!;
    return [
      { title: 'Added to the repositories', changes: adds },
      { title: 'Taken out of the repositories', changes: takesAway },
    ].filter((group) => group.changes.length);
  });
  protected readonly without = computed(() => {
    const { needed, toConfirm } = this.store.plan()!;
    return [
      ...toConfirm
        .filter((c) => c.variable !== null)
        .map((c) => ({
          component: c.component,
          name: c.variable!,
          kind: 'Leads outside the stack',
        })),
      ...needed.map((n) => ({ component: n.component, name: n.variable, kind: 'Not copied' })),
    ];
  });
  /** With no variable it is no value: a scheduled job, which is copied and does not run. */
  protected readonly off = computed(() =>
    this.store
      .plan()!
      .toConfirm.filter((c) => c.variable === null)
      .map((c) => `${c.component}: ${c.field}`),
  );
  protected readonly reasons = computed(() =>
    this.store.plan()!.needed.map((n) => `${n.variable}: ${n.reason}`),
  );
}
