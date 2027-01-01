import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlButton } from '../../../ui/primitives/button';
import { ACCOUNT_PRESETS } from '../data/account-presets';
import { COUNTRIES } from '../data/countries';
import { ModelsService } from '../data/models.service';
import { refusal } from '../data/refusal';

export interface EditedAccount {
  readonly id: string;
  readonly label: string;
  readonly country: string | null;
}

/** Connects an account of a model provider, or changes one. Closes with true when something changed. */
@Component({
  selector: 'app-account-dialog',
  imports: [FlAlert, FlButton, FlDialog, FlField, ReactiveFormsModule],
  template: `
    <fl-dialog [title]="edited ? 'Edit ' + edited.label : 'Connect an account'">
      <form id="account-form" class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="save()">
        @if (!edited) {
          <fl-field label="Provider" for="account-provider">
            <span class="fl-select-wrap">
              <select
                id="account-provider"
                class="fl-select"
                formControlName="preset"
                (change)="usePreset()"
              >
                @for (preset of presets; track preset.id) {
                  <option [value]="preset.id">{{ preset.label }}</option>
                }
              </select>
            </span>
          </fl-field>
        }
        @if (edited || isCustom()) {
          <fl-field
            label="Name"
            for="account-name"
            [error]="wrong('label') ? 'Give it a name.' : null"
          >
            <div class="fl-input fl-input--lg">
              <input id="account-name" formControlName="label" autocomplete="off" />
            </div>
          </fl-field>
        }
        @if (!edited && isCustom()) {
          <fl-field
            label="Address"
            for="account-address"
            hint="Of its OpenAI-compatible API"
            [error]="wrong('baseUrl') ? 'An address starts with https://' : null"
          >
            <div class="fl-input fl-input--lg">
              <input
                id="account-address"
                formControlName="baseUrl"
                placeholder="https://models.example.com/v1"
                autocomplete="off"
              />
            </div>
          </fl-field>
        }
        <fl-field
          [label]="edited ? 'New key' : 'Key'"
          for="account-key"
          [hint]="edited ? 'Leave it empty to keep the one it has' : undefined"
          [error]="wrong('apiKey') ? 'The key is needed.' : null"
        >
          <div class="fl-input fl-input--lg">
            <input
              id="account-key"
              type="password"
              formControlName="apiKey"
              autocomplete="new-password"
            />
          </div>
        </fl-field>
        @if (keysAt(); as link) {
          <a class="fl-link text-fl-body-sm" [href]="link" target="_blank" rel="noopener noreferrer"
            >Make a key there</a
          >
        }
        <fl-field
          label="Country it answers from"
          for="account-country"
          hint="Shown as you say it: Flui does not check it"
        >
          <span class="fl-select-wrap">
            <select id="account-country" class="fl-select" formControlName="country">
              <option value="" [disabled]="!!edited?.country">Not declared</option>
              @for (country of countries; track country.code) {
                <option [value]="country.code">{{ country.name }}</option>
              }
            </select>
          </span>
        </fl-field>
        @if (problem()) {
          <fl-alert tone="error" [title]="edited ? 'Not saved' : 'Not connected'">{{
            problem()
          }}</fl-alert>
        }
      </form>
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button flButton="primary" type="submit" form="account-form" [disabled]="busy()">
          {{ edited ? 'Save' : 'Connect' }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class AccountDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly edited = inject<EditedAccount | null>(DIALOG_DATA);
  private readonly api = inject(ModelsService);
  protected readonly presets = ACCOUNT_PRESETS;
  protected readonly countries = COUNTRIES;
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    preset: [ACCOUNT_PRESETS[0].id],
    label: [this.edited?.label ?? ACCOUNT_PRESETS[0].label, Validators.required],
    baseUrl: [
      ACCOUNT_PRESETS[0].baseUrl,
      [Validators.required, Validators.pattern(/^https?:\/\/.+/)],
    ],
    apiKey: ['', this.edited ? [] : [Validators.required]],
    country: [this.edited?.country ?? ''],
  });
  private readonly preset = signal(ACCOUNT_PRESETS[0]);
  protected readonly isCustom = computed(() => this.preset().id === 'custom');
  protected readonly keysAt = computed(() => (this.edited ? null : this.preset().keysAt));

  protected usePreset(): void {
    const preset = ACCOUNT_PRESETS.find((p) => p.id === this.form.controls.preset.value)!;
    this.preset.set(preset);
    const isCustom = preset.id === 'custom';
    this.form.patchValue({ label: isCustom ? '' : preset.label, baseUrl: preset.baseUrl });
    this.form.markAsUntouched();
  }

  protected wrong(field: 'label' | 'baseUrl' | 'apiKey'): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const { label, baseUrl, apiKey, country } = this.form.getRawValue();
    this.busy.set(true);
    this.problem.set(null);
    try {
      if (this.edited) {
        await this.api.change(this.edited.id, {
          label: label.trim(),
          ...(apiKey && { apiKey }),
          ...(country && { country }),
        });
      } else {
        await this.api.connect({
          label: label.trim(),
          baseUrl: baseUrl.trim(),
          apiKey,
          ...(country && { country }),
        });
      }
      this.ref.close(true);
    } catch (error) {
      this.problem.set(refusal(error));
    } finally {
      this.busy.set(false);
    }
  }
}
