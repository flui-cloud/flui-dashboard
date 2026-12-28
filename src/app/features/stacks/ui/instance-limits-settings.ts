import { Component, computed, inject, resource, signal } from '@angular/core';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import {
  HOW_MANY,
  HOW_MUCH,
  InstanceLimits,
  InstanceSettings,
  LimitKey,
  LimitSwitches,
  LimitTexts,
  OPEN_ADDRESSES,
  OPEN_ONES_STAY,
  WHAT_OPEN_MEANS,
  defaultHint,
  knownTo,
  limitProblem,
  limitsErrorText,
  limitsFrom,
  onThoseThere,
  sameLimits,
  textsOf,
} from '../data/instance-limits';
import { InstanceLimitsService } from '../data/instance-limits.service';
import { LimitFields } from './limit-fields';

@Component({
  selector: 'app-instance-limits-settings',
  imports: [FlAlert, FlButton, FlErrorState, FlLoadingState, FlPanel, LimitFields],
  template: `
    <fl-panel title="Limits of temporary instances">
      @if (limits.error()) {
        <fl-error-state title="Could not load the limits" (retry)="limits.reload()" />
      } @else if (!texts()) {
        <fl-loading-state [rows]="4" />
      } @else {
        <form class="flex flex-col gap-5" (submit)="save($event)">
          @for (group of groups(); track group.title) {
            <app-limit-fields
              [title]="group.title"
              [fields]="group.fields"
              [texts]="texts()!"
              [ranges]="limits.value()!.ranges"
              [hints]="hints()"
              [disabled]="saving()"
              (typed)="write($event.key, $event.text)"
            />
          }
          <div>
            <label class="fl-check">
              <input
                type="checkbox"
                [checked]="diskMustHold()"
                [disabled]="saving()"
                (change)="diskMustHold.set($any($event.target).checked)"
              />
              Only on clusters that can stop volumes at this size
            </label>
            <p class="mt-1 text-fl-body-sm text-fl-ink-muted">Elsewhere a volume can outgrow it.</p>
          </div>
          @if (openAddresses() !== undefined) {
            <div>
              <label class="fl-check">
                <input
                  type="checkbox"
                  [checked]="openAddresses()"
                  [disabled]="saving()"
                  (change)="openAddresses.set($any($event.target).checked)"
                  data-testid="open-addresses"
                />
                {{ openLabel }}
              </label>
              <p class="mt-1 text-fl-body-sm text-fl-ink-muted">
                {{ closes() ? openOnesStay : 'Never one with data or keys of the original.' }}
              </p>
            </div>
          }
          @if (problem(); as message) {
            <fl-alert tone="error" title="Not saved">{{ message }}</fl-alert>
          }
          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="m-0 text-fl-body-sm text-fl-ink-muted">
              For the instances created from now on. {{ there() }}
            </p>
            <div class="flex gap-2">
              <button
                flButton="ghost"
                type="button"
                [disabled]="saving()"
                (click)="useDefaults()"
                data-testid="default-limits"
              >
                Use the defaults
              </button>
              <button
                flButton="primary"
                type="submit"
                [disabled]="!ready()"
                data-testid="save-limits"
              >
                {{ saving() ? 'Saving…' : 'Save' }}
              </button>
            </div>
          </div>
        </form>
      }
    </fl-panel>
  `,
})
export class InstanceLimitsSettings {
  private readonly service = inject(InstanceLimitsService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly groups = computed(() => {
    const settings = this.saved();
    return [
      { title: 'How many at once', fields: HOW_MANY },
      {
        title: 'How much each may use',
        fields: settings ? knownTo(HOW_MUCH, settings) : HOW_MUCH,
      },
    ];
  });
  private readonly fields = computed(() => this.groups().flatMap(({ fields }) => fields));
  protected readonly texts = signal<LimitTexts | null>(null);
  protected readonly diskMustHold = signal(false);
  protected readonly openAddresses = signal<boolean | undefined>(undefined);
  protected readonly openLabel = OPEN_ADDRESSES;
  protected readonly openOnesStay = OPEN_ONES_STAY;
  protected readonly saving = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly limits = resource({
    loader: async () => {
      const limits = await this.service.read();
      this.show(limits);
      return limits;
    },
  });

  protected readonly there = computed(() => onThoseThere(this.fields()));

  private readonly saved = computed(() => (this.limits.hasValue() ? this.limits.value() : null));
  protected readonly closes = computed(
    () => this.openAddresses() === false && this.saved()?.openAddresses === true,
  );
  private readonly switches = computed<LimitSwitches>(() => {
    const openAddresses = this.openAddresses();
    return {
      diskMustHold: this.diskMustHold(),
      ...(openAddresses === undefined ? {} : { openAddresses }),
    };
  });
  private readonly typed = computed(() => {
    const texts = this.texts();
    return texts ? limitsFrom(texts, this.switches(), this.fields()) : null;
  });
  protected readonly ready = computed(() => {
    const typed = this.typed();
    const saved = this.saved();
    return (
      !this.saving() &&
      !!typed &&
      !!saved &&
      !sameLimits(typed, saved) &&
      this.fields().every((f) => !limitProblem(this.texts()![f.key], f, saved.ranges[f.key]))
    );
  });
  protected readonly hints = computed(() => {
    const settings = this.saved();
    if (!settings) return {};
    return Object.fromEntries(this.fields().map((f) => [f.key, defaultHint(f, settings.defaults)]));
  });

  protected write(key: LimitKey, text: string): void {
    this.texts.update((all) => (all ? { ...all, [key]: text } : all));
    this.problem.set(null);
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const typed = this.typed();
    if (!this.ready() || !typed) return;
    if (typed.openAddresses && !this.saved()?.openAddresses && !(await this.mayOpen())) return;
    await this.send(() => this.service.save(typed));
  }

  protected async useDefaults(): Promise<void> {
    const closes = this.saved()?.openAddresses
      ? ['No new instance can be opened without signing in.', OPEN_ONES_STAY]
      : [];
    const agreed = await this.confirm.confirm({
      title: 'Go back to the default limits?',
      body: ['All the limits on this page are replaced.', this.there(), ...closes].join(' '),
      confirmLabel: 'Use the defaults',
    });
    if (agreed) await this.send(() => this.service.useDefaults());
  }

  private mayOpen(): Promise<boolean> {
    return this.confirm.confirm({
      title: 'Allow instances anybody can open?',
      body: `${WHAT_OPEN_MEANS} A project can say no for itself.`,
      confirmLabel: 'Allow them',
    });
  }

  private async send(change: () => Promise<InstanceSettings>): Promise<void> {
    this.saving.set(true);
    this.problem.set(null);
    try {
      const limits = await change();
      this.limits.set(limits);
      this.show(limits);
      this.toast.showSuccess('Limits saved');
    } catch (error) {
      this.problem.set(limitsErrorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  private show(limits: InstanceLimits): void {
    this.texts.set(textsOf(limits));
    this.diskMustHold.set(limits.diskMustHold);
    this.openAddresses.set(limits.openAddresses);
  }
}
