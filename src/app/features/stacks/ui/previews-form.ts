import { Component, computed, inject } from '@angular/core';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import { CopiedStackStore } from '../data/copied-stack.store';
import { durationText, lifetimes } from '../data/instance-view';
import { PreviewsDraftStore } from '../data/previews-draft.store';
import { SWITCHES, WorkflowChange } from '../data/previews-draft';
import { NEVER_BACKED_UP } from '../data/previews-view';
import { DeliveryChoice } from './delivery-choice';

const LONGEST_USUAL = 336;
const USUAL_WAITS = [1, 4, 24, 72, 168];

@Component({
  selector: 'app-previews-form',
  imports: [DeliveryChoice, FlField, FlPanel],
  template: `
    @let draft = store.draft()!;
    <fl-panel title="What Flui does by itself">
      <div class="flex flex-col gap-3">
        @for (item of switches; track item.key) {
          <label class="fl-check items-start">
            <input
              type="checkbox"
              [checked]="draft[item.key]"
              (change)="store.set(item.key, $any($event.target).checked)"
              [attr.data-testid]="'switch-' + item.key"
            />
            <span class="flex flex-col">
              <span>{{ item.label }}</span>
              @if (item.hint) {
                <span class="text-fl-body-sm text-fl-ink-muted">{{ item.hint }}</span>
              }
            </span>
          </label>
        }
      </div>
      @if (draft.lastBackup !== undefined && store.on()) {
        <label class="fl-check mt-3 items-start">
          <input
            type="checkbox"
            [checked]="draft.lastBackup"
            (change)="store.set('lastBackup', $any($event.target).checked)"
            data-testid="preview-last-backup"
          />
          <span class="flex flex-col">
            <span>Back up its databases before Flui removes it</span>
            <span class="text-fl-body-sm text-fl-ink-muted">
              Kept 30 days, then deleted. When the backup fails, the instance stays until somebody
              looks at it.
            </span>
            @if (draft.lastBackup) {
              <span class="text-fl-body-sm text-fl-ink-muted" data-testid="never-backed-up">{{
                neverBackedUp
              }}</span>
            }
          </span>
        </label>
      }
      <div class="mt-5 grid gap-4 md:grid-cols-2">
        <fl-field label="Each instance lasts" for="preview-hours">
          <span class="fl-select-wrap">
            <select
              id="preview-hours"
              class="fl-select"
              (change)="store.set('hours', +valueOf($event) || null)"
            >
              <option value="" [selected]="!draft.hours">As any other temporary instance</option>
              @for (hours of hourOptions(); track hours) {
                <option [value]="hours" [selected]="hours === draft.hours">
                  {{ duration(hours) }}
                </option>
              }
            </select>
          </span>
        </fl-field>
        @if (clusters().length) {
          <fl-field label="Cluster" for="preview-cluster">
            <span class="fl-select-wrap">
              <select
                id="preview-cluster"
                class="fl-select"
                (change)="store.set('clusterId', valueOf($event) || null)"
              >
                <option value="" [selected]="!draft.clusterId">The one of the stack</option>
                @for (cluster of clusters(); track cluster.id) {
                  <option [value]="cluster.id" [selected]="cluster.id === draft.clusterId">
                    {{ cluster.name }}
                  </option>
                }
              </select>
            </span>
          </fl-field>
        }
        @if (draft.remove && draft.removeAfterHours !== undefined) {
          <fl-field label="Removed after it is closed" for="preview-wait">
            <span class="fl-select-wrap">
              <select
                id="preview-wait"
                class="fl-select"
                (change)="store.set('removeAfterHours', +valueOf($event) || null)"
              >
                <option value="" [selected]="!draft.removeAfterHours">At once</option>
                @for (hours of waits(); track hours) {
                  <option [value]="hours" [selected]="hours === draft.removeAfterHours">
                    {{ duration(hours) }} after
                  </option>
                }
              </select>
            </span>
          </fl-field>
        }
        @if (draft.update && draft.onForcePush !== undefined) {
          <fl-field
            label="When its history is rewritten"
            for="preview-force-push"
            [hint]="
              draft.onForcePush === 'recreate'
                ? 'Not one with data of the original: it keeps it.'
                : undefined
            "
          >
            <span class="fl-select-wrap">
              <select
                id="preview-force-push"
                class="fl-select"
                (change)="store.set('onForcePush', $any(valueOf($event)))"
              >
                <option value="keep" [selected]="draft.onForcePush === 'keep'">
                  Keep its data
                </option>
                <option value="recreate" [selected]="draft.onForcePush === 'recreate'">
                  Throw its data away and start again
                </option>
              </select>
            </span>
          </fl-field>
        }
      </div>
    </fl-panel>

    <fl-panel title="Repositories" [flush]="true">
      <p class="px-4 pt-3 pb-1 text-fl-body-sm text-fl-ink-muted">
        A component is previewed once its repository has the workflow that builds its pull requests.
      </p>
      <ul class="divide-y divide-fl-border-subtle text-fl-body">
        @for (item of components(); track item.applicationId; let i = $index) {
          <li
            class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3"
            data-testid="workflow-choice"
          >
            <span class="flex min-w-0 flex-1 basis-60 flex-col">
              <span class="font-medium" [id]="'workflow-of-' + i">{{ item.component }}</span>
              <span class="text-fl-body-sm break-words text-fl-ink-muted">{{
                item.workflow === 'not_possible' ? item.reason : item.repository
              }}</span>
            </span>
            @if (item.workflow === 'not_possible') {
              <span class="text-fl-body-sm text-fl-ink-muted">Not possible</span>
            } @else {
              <span class="fl-select-wrap w-full sm:w-64">
                <select
                  class="fl-select"
                  [attr.aria-labelledby]="'workflow-of-' + i"
                  (change)="choose(item.component, $event)"
                >
                  @for (option of item.options; track option.value) {
                    <option
                      [value]="option.value"
                      [selected]="option.value === (draft.workflows[item.component] ?? '')"
                    >
                      {{ option.label }}
                    </option>
                  }
                </select>
              </span>
            }
          </li>
        }
      </ul>
      @if (store.touches()) {
        <div class="border-t border-fl-border-subtle px-4 py-3">
          <app-delivery-choice
            [delivery]="draft.delivery"
            (deliveryChange)="store.setDelivery($event)"
          />
        </div>
      }
    </fl-panel>
  `,
  host: { class: 'fl-stack' },
})
export class PreviewsForm {
  protected readonly neverBackedUp = NEVER_BACKED_UP;
  protected readonly store = inject(PreviewsDraftStore);
  private readonly source = inject(CopiedStackStore);

  protected readonly switches = SWITCHES;
  protected readonly duration = durationText;
  protected readonly hourOptions = computed(() => {
    const now = this.store.read()?.hours;
    return lifetimes(LONGEST_USUAL, ...(now ? [now] : []));
  });
  protected readonly waits = computed(() => {
    const now = this.store.read()?.removeAfterHours;
    return [...new Set([...USUAL_WAITS, ...(now ? [now] : [])])].sort((a, b) => a - b);
  });
  /** One that is set but not among those to choose from stays, or saving would drop it. */
  protected readonly clusters = computed(() => {
    const own = this.source.stack()?.clusterId;
    const set = this.store.read()?.clusterId;
    const others = this.source
      .clusters()
      .filter(({ id }) => id !== own || id === set)
      .map(({ id, name }) => ({ id, name }));
    return set && !others.some(({ id }) => id === set)
      ? [...others, { id: set, name: 'The one set now, which is not available' }]
      : others;
  });
  protected readonly components = computed(() =>
    this.store.read()!.components.map((c) => ({
      ...c,
      options:
        c.workflow === 'installed'
          ? [
              { value: '', label: 'Keep it set up' },
              { value: 'setUp', label: 'Update the workflow' },
              { value: 'takeAway', label: 'Take it out' },
            ]
          : [
              { value: '', label: 'Leave it as it is' },
              { value: 'setUp', label: 'Set it up' },
            ],
    })),
  );

  protected choose(component: string, event: Event): void {
    this.store.setWorkflow(component, (this.valueOf(event) || null) as WorkflowChange | null);
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }
}
