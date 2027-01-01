import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  model,
  output,
} from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlWizardSteps, WizardStep } from '../../../ui/patterns/wizard-steps';
import { FlButton } from '../../../ui/primitives/button';
import { ConnectionGuide, fieldsOf, filled } from './connection-guide';
import { ProviderCredentialInput } from './provider-credential-input';
import { ProviderGuideCommand } from './provider-guide-command';
import { ProviderGuideStep } from './provider-guide-step';
import { CredentialFieldDefinition } from './provider-presentation';

const PICK_REGIONS = 'Pick regions';

/** Walks a person through the provider's console and collects the values on the way. */
@Component({
  selector: 'app-provider-guide',
  imports: [
    ReactiveFormsModule,
    FlAlert,
    FlField,
    FlPanel,
    FlWizardSteps,
    FlButton,
    ProviderCredentialInput,
    ProviderGuideCommand,
    ProviderGuideStep,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'block' },
  template: `
    @if (shown() === 'command' && guide().command; as command) {
      <fl-panel title="One command">
        <div class="flex flex-col gap-6 md:p-2">
          <app-provider-guide-command
            [command]="command"
            [providerName]="providerName()"
            [disabled]="demo()"
            [placeholder]="placeholder()"
            (found)="fill($event)"
          />
          @if (problem()) {
            <fl-alert tone="error" title="The connection does not work yet">{{
              problem()
            }}</fl-alert>
          }
          <div class="flex justify-end">
            <button
              flButton="primary"
              type="button"
              data-testid="wizard-next"
              [disabled]="checking() || !(demo() || printed() || complete())"
              (click)="afterCommand()"
            >
              {{ checking() ? 'Checking…' : complete() || demo() ? checkLabel() : 'Next' }}
            </button>
          </div>
        </div>
      </fl-panel>
    } @else {
      <div class="fl-wizard">
        <fl-wizard-steps
          data-testid="guide-steps"
          [steps]="names()"
          [current]="at()"
          (stepSelect)="at.set($event)"
        />
        <fl-panel [title]="step().title">
          <span panelActions class="fl-muted text-fl-caption">
            {{ step().optional ? 'Optional' : '' }}
          </span>
          <div class="flex flex-col gap-6 md:p-2">
            <app-provider-guide-step [step]="step()" />
            @if (asked().length > 0) {
              <form
                [formGroup]="form()"
                class="grid gap-5 border-t border-fl-border pt-6 lg:grid-cols-2"
              >
                @for (field of asked(); track field.key) {
                  <app-provider-credential-input
                    [form]="form()"
                    [field]="field"
                    [checks]="guide().checks"
                    [hinted]="!step().shows"
                    [placeholder]="demo() ? placeholder() : ''"
                  />
                }
                @if (asksExpiry()) {
                  <fl-field label="Key expiry date (optional)" for="credential-expiry">
                    <span class="fl-input fl-input--lg">
                      <input id="credential-expiry" type="date" formControlName="expiresAt" />
                    </span>
                  </fl-field>
                }
              </form>
            }
            @if (last() && problem()) {
              <fl-alert tone="error" title="The connection does not work yet">{{
                problem()
              }}</fl-alert>
            }
            <div class="flex flex-wrap justify-between gap-2">
              <button flButton type="button" [disabled]="at() === 0" (click)="at.set(at() - 1)">
                Back
              </button>
              <button
                flButton="primary"
                type="button"
                data-testid="wizard-next"
                [disabled]="checking() || !ready()"
                (click)="next()"
              >
                {{ checking() ? 'Checking…' : last() ? checkLabel() : 'Next' }}
              </button>
            </div>
          </div>
        </fl-panel>
      </div>
    }
  `,
})
export class ProviderGuide {
  readonly form = input.required<FormGroup>();
  readonly guide = input.required<ConnectionGuide>();
  readonly fields = input.required<CredentialFieldDefinition[]>();
  readonly providerName = input.required<string>();
  readonly supportsExpiry = input(false);
  readonly checking = input(false);
  readonly problem = input('');
  readonly demo = input(false);
  readonly placeholder = input('');
  /** What follows the steps of the guide; empty when nothing does. */
  readonly after = input(PICK_REGIONS);
  readonly finish = input('Check connection');
  readonly shown = model<string>('steps');
  readonly at = model(0);
  readonly check = output<void>();

  protected readonly step = computed(() => this.guide().steps[this.at()]);
  protected readonly last = computed(() => this.at() === this.guide().steps.length - 1);
  protected readonly asked = computed(() => fieldsOf(this.step(), this.fields()));
  protected readonly names = computed<WizardStep[]>(() => guideSteps(this.guide(), this.after()));
  protected readonly printed = linkedSignal({ source: this.shown, computation: () => false });
  protected readonly asksExpiry = computed(
    () =>
      this.supportsExpiry() &&
      this.step() ===
        this.guide().steps.find((step) =>
          fieldsOf(step, this.fields()).some((field) => field.secret),
        ),
  );
  protected readonly checkLabel = computed(() => (this.problem() ? 'Check again' : this.finish()));

  protected complete(): boolean {
    return this.form().valid;
  }

  protected ready(): boolean {
    if (this.demo()) return true;
    return this.last() ? this.complete() : filled(this.form(), this.step());
  }

  protected next(): void {
    if (this.last()) this.check.emit();
    else this.at.set(this.at() + 1);
  }

  protected fill(values: Record<string, string>): void {
    this.form().patchValue(values);
    this.printed.set(Object.keys(values).length > 0);
  }

  /** A command cannot know everything: what it left out is asked in its own step. */
  protected afterCommand(): void {
    if (this.demo() || this.complete()) {
      this.check.emit();
      return;
    }
    const missing = this.guide().steps.findIndex((step) => !filled(this.form(), step));
    this.at.set(Math.max(0, missing));
    this.shown.set('steps');
  }
}

export function guideSteps(guide: ConnectionGuide, after = PICK_REGIONS): WizardStep[] {
  return [...guide.steps.map(({ title }) => title), ...(after ? [after] : [])].map((name) => ({
    name,
  }));
}
