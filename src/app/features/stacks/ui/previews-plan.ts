import { Component, computed, inject } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { ClusterService } from '../../service/cluster.service';
import { PreviewsDraftStore } from '../data/previews-draft.store';
import { SWITCHES, detailsOf, isOn } from '../data/previews-draft';
import { backupTexts, placeText, removalText } from '../data/previews-view';
import { WorkflowChanges } from './workflow-changes';

/** What saving would do, before anything is touched. */
@Component({
  selector: 'app-previews-plan',
  imports: [FlAlert, FlPanel, WorkflowChanges],
  template: `
    @let plan = store.plan()!;
    @if (plan.blocked.length) {
      <fl-alert tone="error" title="It cannot be saved like this" data-testid="previews-blocked">
        <ul class="flex list-disc flex-col gap-1 pl-4">
          @for (blocked of plan.blocked; track $index) {
            <li>{{ blocked.message }}</li>
          }
        </ul>
      </fl-alert>
    }
    @if (store.removesOthers(); as why) {
      <fl-alert
        tone="warning"
        title="What saving removes has changed since you reviewed it"
        data-testid="previews-changed"
        >{{ why }}</fl-alert
      >
    }
    @if (store.removesNow()) {
      <fl-alert tone="warning" [title]="removal().title" data-testid="previews-remove">
        @if (plan.removesNow) {
          <p>
            Their pull request is closed already{{
              store.letsEndedGo() ? ', or their end has come' : ''
            }}.
          </p>
          <ul class="mt-1 flex list-disc flex-col gap-1 pl-4 [overflow-wrap:anywhere]">
            @for (gone of plan.removesNow; track $index) {
              <li>
                {{ gone.name ?? 'An instance you cannot see' }}, of #{{ gone.number }} in
                {{ gone.repository }}
                @if (backups()?.[$index]; as said) {
                  <span class="block text-fl-body-sm">{{ said }}</span>
                }
              </li>
            }
          </ul>
        } @else {
          <p>GitHub could not say which pull requests are closed. More under Good to know.</p>
        }
      </fl-alert>
    }
    @if (plan.copiedAsIs.length) {
      <fl-alert
        tone="warning"
        title="Whoever can open a pull request can read these values"
        data-testid="previews-readable"
      >
        <p>Every instance takes them from the stack as they are.</p>
        <ul class="mt-1 flex flex-col gap-0.5">
          @for (v of plan.copiedAsIs; track $index) {
            <li>
              {{ v.component }}: <span class="fl-mono break-all">{{ v.variable }}</span>
            </li>
          }
        </ul>
      </fl-alert>
    }
    <fl-panel title="What Flui will do by itself">
      @if (on().length) {
        <ul class="flex list-disc flex-col gap-1 pl-4 text-fl-body" data-testid="plan-on">
          @for (label of on(); track label) {
            <li>{{ label }}</li>
          }
        </ul>
        <p class="mt-3 text-fl-body-sm text-fl-ink-muted">{{ place() }} {{ details() }}</p>
      } @else {
        <p class="text-fl-body" data-testid="plan-off">
          Nothing.
          {{ store.removesNow() ? 'The other instances' : 'The instances there are now' }} stay
          until they end or somebody removes them.
        </p>
      }
    </fl-panel>
    @for (group of repositories(); track group.title) {
      <app-workflow-changes [title]="group.title" [where]="group.where" [changes]="group.changes" />
    }
    @if (without().length) {
      <fl-panel title="Missing, or outside the stack" [count]="without().length">
        <ul class="flex flex-col gap-1.5 text-fl-body" data-testid="previews-without">
          @for (item of without(); track $index) {
            <li>
              {{ item.component }}: <span class="fl-mono break-all">{{ item.name }}</span>
              <span class="block text-fl-body-sm text-fl-ink-muted">{{ item.reason }}</span>
            </li>
          }
        </ul>
      </fl-panel>
    }
    @if (plan.notes.length) {
      <fl-panel title="Good to know">
        <ul
          class="flex list-disc flex-col gap-1.5 pl-4 text-fl-body-sm select-text [overflow-wrap:anywhere]"
        >
          @for (note of plan.notes; track $index) {
            <li>{{ note }}</li>
          }
        </ul>
      </fl-panel>
    }
  `,
  host: { class: 'fl-stack' },
})
export class PreviewsPlanView {
  protected readonly store = inject(PreviewsDraftStore);
  private readonly clusters = inject(ClusterService);

  protected readonly on = computed(() => {
    const plan = this.store.plan()!;
    return isOn(plan) ? SWITCHES.filter(({ key }) => plan[key]).map(({ label }) => label) : [];
  });
  protected readonly details = computed(() => detailsOf(this.store.plan()!));
  protected readonly removal = computed(() => removalText(this.store.plan()!));
  protected readonly backups = computed(() => backupTexts(this.store.plan()!));
  protected readonly place = computed(() =>
    placeText(
      this.store.plan()!,
      (id) => this.clusters.clusters().find((cluster) => cluster.id === id)?.name,
    ),
  );
  protected readonly repositories = computed(() => {
    const { adds, takesAway } = this.store.plan()!;
    return [
      { title: 'Added to the repositories', where: 'in', changes: adds },
      { title: 'Taken out of the repositories', where: 'from', changes: takesAway },
    ].filter((group) => group.changes.length);
  });
  protected readonly without = computed(() => {
    const { needed, toConfirm } = this.store.plan()!;
    return [
      ...toConfirm.map((c) => ({
        component: c.component,
        name: c.variable ?? c.field,
        reason: c.variable
          ? 'It leads outside the stack, so the instances go without it.'
          : 'It leads outside the stack.',
      })),
      ...needed.map((n) => ({ component: n.component, name: n.variable, reason: n.reason })),
    ];
  });
}
