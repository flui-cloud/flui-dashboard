import { Component, OnInit, inject, input, output } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlButton } from '../../../ui/primitives/button';
import type { UseKeyValues } from '../../service/provider-use-keys.service';
import type { UseKeyField } from './provider-use-keys';

/** Asks for a key made for one use. What was typed stays until the key is accepted. */
@Component({
  selector: 'app-provider-use-key-form',
  imports: [ReactiveFormsModule, FlAlert, FlButton, FlField],
  template: `
    <form
      class="fl-stack border-t border-fl-border pt-4"
      [formGroup]="form"
      (ngSubmit)="submit()"
      [attr.data-testid]="use() + '-key-form'"
    >
      <p class="text-fl-body-sm text-fl-ink-muted">{{ intro() }}</p>
      @for (field of fields(); track field.key) {
        <fl-field [label]="field.label" [for]="use() + '-' + field.key" [hint]="field.hint || ''">
          @if (field.options) {
            <span class="fl-select-wrap">
              <select
                class="fl-select"
                [id]="use() + '-' + field.key"
                [formControlName]="field.key"
              >
                @for (option of field.options; track option.value) {
                  <option [value]="option.value">{{ option.label }}</option>
                }
              </select>
            </span>
          } @else {
            <span class="fl-input fl-input--lg">
              <input
                [id]="use() + '-' + field.key"
                [type]="field.secret ? 'password' : 'text'"
                [formControlName]="field.key"
                autocomplete="off"
                spellcheck="false"
              />
            </span>
          }
        </fl-field>
      }
      @if (error()) {
        <fl-alert tone="error" title="The key was not connected">{{ error() }}</fl-alert>
      }
      @if (saving()) {
        <p class="text-fl-body-sm text-fl-ink-muted" role="status">
          Flui is trying the key. This can take a few minutes.
        </p>
      }
      <div class="flex justify-end gap-2">
        <button flButton="ghost" type="button" [disabled]="saving()" (click)="cancelled.emit()">
          Cancel
        </button>
        <button flButton="primary" type="submit" [disabled]="form.invalid || saving()">
          {{ saving() ? 'Trying…' : 'Connect' }}
        </button>
      </div>
    </form>
  `,
})
export class ProviderUseKeyForm implements OnInit {
  private readonly fb = inject(FormBuilder);

  readonly use = input.required<'storage' | 'dns'>();
  readonly intro = input.required<string>();
  readonly fields = input.required<readonly UseKeyField[]>();
  readonly saving = input(false);
  readonly error = input('');
  readonly submitted = output<UseKeyValues>();
  readonly cancelled = output<void>();

  protected form: FormGroup = this.fb.group({});

  ngOnInit(): void {
    this.form = this.fb.group(
      Object.fromEntries(
        this.fields().map((f) => [
          f.key,
          [f.options?.[0].value ?? '', f.required === false ? [] : Validators.required],
        ]),
      ),
    );
  }

  protected submit(): void {
    if (this.form.invalid || this.saving()) return;
    const typed = Object.entries(this.form.value as Record<string, string>);
    this.submitted.emit(
      Object.fromEntries(
        typed.map(([key, value]) => [key, value.trim()]).filter(([, value]) => value),
      ),
    );
  }
}
