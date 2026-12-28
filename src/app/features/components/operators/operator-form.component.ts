import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, forkJoin, of } from 'rxjs';
import { OperatorsService } from '../../../core/api/api/operators.service';
import { CreateOperatorDto } from '../../../core/api/model/createOperatorDto';
import { OperatorDto } from '../../../core/api/model/operatorDto';
import { OperatorOptionsDto } from '../../../core/api/model/operatorOptionsDto';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { ACTION_ICONS, LIMIT_LABELS, WATCH_ICONS } from '../../model/operators.models';
import { AssistantModelSelectionService } from '../../service/assistant-model-selection.service';
import { InferenceSettingsService } from '../../service/inference-settings.service';
import { AgentKeyApplicationPickerComponent } from '../settings/agent-keys/agent-key-application-picker.component';
import { AgentKeyProjectPickerComponent } from '../settings/agent-keys/agent-key-project-picker.component';
import { OPERATOR_ICONS } from './operator-icons';
import { saidBy } from './operators.component';

type Limits = Record<string, number>;

@Component({
  selector: 'app-operator-form',
  imports: [
    FormsModule,
    FlAlert,
    FlField,
    FlPageHeader,
    FlErrorState,
    FlLoadingState,
    FlButton,
    FlIcon,
    AgentKeyApplicationPickerComponent,
    AgentKeyProjectPickerComponent,
  ],
  providers: [OPERATOR_ICONS],
  template: `
    <div class="fl-page max-w-[760px]">
      <fl-page-header
        [title]="id ? 'Change Operator' : 'New Operator'"
        [breadcrumb]="[{ label: 'Operators', link: '/operators' }, { label: id ? name() : 'New' }]"
      />

      @if (options(); as choices) {
        <form class="flex flex-col gap-6" (ngSubmit)="save()">
          <fl-field label="Name" for="name">
            <div class="fl-input fl-input--lg">
              <input
                id="name"
                name="name"
                maxlength="60"
                autocomplete="off"
                placeholder="Shop on call"
                [ngModel]="name()"
                (ngModelChange)="name.set($event)"
              />
            </div>
          </fl-field>

          <section class="flex flex-col gap-2" data-testid="reach">
            <h2 class="m-0 text-fl-body-sm font-semibold">Looks after</h2>
            <app-agent-key-application-picker
              [selected]="applicationIds()"
              [suggestDefault]="!id"
              (selectionChange)="applicationIds.set($event)"
            />
            <details class="fl-more" [open]="projectIds().length > 0">
              <summary>
                <fl-icon class="is-chevron" name="lucideChevronRight" />Whole projects
              </summary>
              <app-agent-key-project-picker
                [selected]="projectIds()"
                (selectionChange)="projectIds.set($event)"
              />
            </details>
          </section>

          <section class="flex flex-col gap-2">
            <h2 class="m-0 text-fl-body-sm font-semibold">Starts when</h2>
            <div class="fl-choices" role="group" aria-label="Starts when">
              @for (watch of choices.watches; track watch.name) {
                <button
                  type="button"
                  class="fl-choice"
                  [attr.aria-pressed]="watches().includes(watch.name)"
                  (click)="flip(watches, watch.name)"
                >
                  <fl-icon [name]="watchIcons[watch.name] ?? 'lucideZap'" [size]="20" />{{
                    watch.label
                  }}
                </button>
              }
            </div>
          </section>

          <section class="flex flex-col gap-2">
            <h2 class="m-0 text-fl-body-sm font-semibold">May ask you to</h2>
            <div class="fl-choices" role="group" aria-label="May ask you to">
              @for (action of choices.actions; track action.name) {
                <button
                  type="button"
                  class="fl-choice"
                  [attr.aria-pressed]="actions().includes(action.name)"
                  (click)="flip(actions, action.name)"
                >
                  <fl-icon [name]="actionIcons[action.name] ?? 'lucideZap'" [size]="20" />{{
                    action.label
                  }}
                </button>
              }
            </div>
          </section>

          <details class="fl-more" [open]="!!notes()">
            <summary>
              <fl-icon class="is-chevron" name="lucideChevronRight" />What matters to you
            </summary>
            <textarea
              class="fl-textarea"
              name="notes"
              aria-label="What matters to you"
              maxlength="2000"
              placeholder="The checkout comes first."
              [ngModel]="notes()"
              (ngModelChange)="notes.set($event)"
            ></textarea>
          </details>

          <details class="fl-more" data-testid="limits">
            <summary>
              <fl-icon class="is-chevron" name="lucideChevronRight" />Limits and AI model
            </summary>
            <div class="grid grid-cols-2 gap-3">
              @for (bound of choices.limits; track bound.name) {
                <fl-field [label]="limitLabels[bound.name] ?? bound.name" [for]="bound.name">
                  <div class="fl-input fl-input--lg">
                    <input
                      type="number"
                      inputmode="numeric"
                      [id]="bound.name"
                      [name]="bound.name"
                      [min]="bound.min"
                      [max]="bound.max"
                      [ngModel]="limits()[bound.name]"
                      (ngModelChange)="setLimit(bound.name, $event)"
                    />
                  </div>
                </fl-field>
              }
              <fl-field class="col-span-2" label="AI model" for="model">
                <div class="fl-select-wrap">
                  <select
                    class="fl-select"
                    id="model"
                    (change)="model.set(models()[+$any($event.target).value]?.key ?? '')"
                  >
                    @for (option of models(); track option.key; let at = $index) {
                      <option [value]="at" [selected]="option.key === model()">
                        {{ option.label }}
                      </option>
                    }
                  </select>
                </div>
              </fl-field>
            </div>
          </details>

          @if (problem(); as said) {
            <fl-alert tone="error" title="Not saved">{{ said }}</fl-alert>
          }
          <div class="flex gap-3">
            <button
              flButton="primary"
              class="flex-1 sm:flex-none"
              type="submit"
              [disabled]="!ready() || busy()"
              data-testid="save"
            >
              <fl-icon name="lucideCheck" />{{ id ? 'Save' : 'Put on watch' }}
            </button>
            @if (id) {
              <button
                flButton="ghost"
                type="button"
                [disabled]="busy()"
                (click)="remove()"
                data-testid="delete"
              >
                Delete
              </button>
            }
          </div>
        </form>
      } @else if (unread()) {
        <fl-error-state title="Flui did not answer" (retry)="load()" />
      } @else {
        <fl-loading-state [rows]="6" />
      }
    </div>
  `,
})
export class OperatorFormComponent {
  private readonly api = inject(OperatorsService);
  private readonly router = inject(Router);
  private readonly confirmer = inject(ConfirmService);
  private readonly selection = inject(AssistantModelSelectionService);
  private readonly inference = inject(InferenceSettingsService);

  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  protected readonly actionIcons = ACTION_ICONS;
  protected readonly watchIcons = WATCH_ICONS;
  protected readonly limitLabels = LIMIT_LABELS;

  protected readonly options = signal<OperatorOptionsDto | null>(null);
  protected readonly unread = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected readonly name = signal('');
  protected readonly applicationIds = signal<string[]>([]);
  protected readonly projectIds = signal<string[]>([]);
  protected readonly watches = signal<string[]>([]);
  protected readonly actions = signal<string[]>([]);
  protected readonly notes = signal('');
  protected readonly limits = signal<Limits>({});
  protected readonly model = signal('');

  protected readonly models = computed(() => {
    const known = this.selection.pickerOptions().map(({ label, opts }) => ({
      label: opts ? label : 'The usual one',
      key: opts ? keyOf(opts) : '',
      opts,
    }));
    const chosen = this.model();
    if (!chosen || known.some((o) => o.key === chosen)) return known;
    const [connectionId, provider, model] = chosen.split('|');
    return [
      ...known,
      {
        label: model || provider || 'The one set before',
        key: chosen,
        opts: { connectionId, provider, model },
      },
    ];
  });

  protected readonly ready = computed(
    () => !!this.name().trim() && this.applicationIds().length + this.projectIds().length > 0,
  );

  constructor() {
    this.inference.loadProviders();
    this.inference.loadConnections();
    void this.load();
  }

  protected async load(): Promise<void> {
    this.unread.set(false);
    try {
      const [options, all] = await firstValueFrom(
        forkJoin([
          this.api.operatorsControllerOptions(),
          this.id ? this.api.operatorsControllerList() : of([]),
        ]),
      );
      const mine = all.find((o) => o.id === this.id);
      if (this.id && !mine) {
        await this.router.navigateByUrl('/operators', { replaceUrl: true });
        return;
      }
      this.limits.set(Object.fromEntries(options.limits.map((l) => [l.name, l.usual])));
      if (mine) this.show(mine);
      else this.watches.set(options.watches.map((w) => w.name));
      this.options.set(options);
    } catch {
      this.unread.set(true);
    }
  }

  private show(operator: OperatorDto): void {
    this.name.set(operator.name);
    this.applicationIds.set(operator.applications.map((a) => a.id));
    this.projectIds.set(operator.projects.map((p) => p.id));
    this.watches.set([...operator.watches]);
    this.actions.set([...operator.actions]);
    this.notes.set(operator.instructions ?? '');
    this.limits.set({ ...operator.limits });
    this.model.set(keyOf(operator));
  }

  protected flip(list: typeof this.watches, name: string): void {
    list.update((now) => (now.includes(name) ? now.filter((n) => n !== name) : [...now, name]));
  }

  protected setLimit(name: string, value: number | null): void {
    this.limits.update((now) => ({ ...now, [name]: Number(value) }));
  }

  protected async save(): Promise<void> {
    if (!this.ready() || this.busy()) return;
    const [connectionId, provider, model] = this.model().split('|');
    const body = {
      name: this.name().trim(),
      applicationIds: this.applicationIds(),
      projectIds: this.projectIds(),
      watches: this.watches(),
      actions: this.actions(),
      instructions: this.notes().trim() || null,
      connectionId: connectionId || null,
      provider: provider || null,
      model: model || null,
      limits: this.limits(),
    } as CreateOperatorDto;
    await this.doing(() =>
      this.id
        ? firstValueFrom(this.api.operatorsControllerUpdate(this.id, body))
        : firstValueFrom(this.api.operatorsControllerCreate(body)),
    );
  }

  protected async remove(): Promise<void> {
    const sure = await this.confirmer.confirm({
      title: `Delete ${this.name()}?`,
      body: 'What it found goes too. The activity log keeps the changes it asked for.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (sure) await this.doing(() => firstValueFrom(this.api.operatorsControllerRemove(this.id!)));
  }

  private async doing(work: () => Promise<unknown>): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      await work();
      await this.router.navigateByUrl('/operators');
    } catch (error) {
      this.problem.set(saidBy(error));
    } finally {
      this.busy.set(false);
    }
  }
}

function keyOf(choice: {
  connectionId?: string | null;
  provider?: string | null;
  model?: string | null;
}): string {
  const parts = [choice.connectionId, choice.provider, choice.model].map((v) => v ?? '');
  return parts.some(Boolean) ? parts.join('|') : '';
}
