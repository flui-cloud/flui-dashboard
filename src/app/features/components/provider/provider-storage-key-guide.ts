import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ObjectStorageKeyFormDto } from '../../../core/api';
import { FlField } from '../../../ui/patterns/field';
import { FlSegmented } from '../../../ui/patterns/filter-bar';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import type { UseKeyValues } from '../../service/provider-use-keys.service';
import type { ConnectionGuide } from './connection-guide';
import { ProviderGuide } from './provider-guide';
import type { CredentialFieldDefinition } from './provider-presentation';
import { placesOf } from './provider-use-keys';

/** Makes the key for backups at the provider, one page of its console at a time. */
@Component({
  selector: 'app-provider-storage-key-guide',
  imports: [ReactiveFormsModule, FlButton, FlField, FlPanel, FlSegmented, ProviderGuide],
  host: { class: 'fl-stack', 'data-testid': 'storage-key-guide' },
  template: `
    <fl-panel [title]="'Connect ' + asked().name">
      <button
        panelActions
        flButton="ghost"
        size="sm"
        type="button"
        [disabled]="saving() && !waiting()"
        (click)="cancelled.emit()"
      >
        Cancel
      </button>
      <div class="flex flex-col gap-5" [formGroup]="form">
        @if (guide().needs; as needs) {
          <p class="text-fl-body-sm text-fl-ink-muted">{{ needs }}</p>
        }
        <fl-field
          class="lg:max-w-lg"
          label="Where backups are kept"
          for="storage-region"
          [hint]="aboutPlace()"
        >
          <span class="fl-select-wrap">
            <select class="fl-select" id="storage-region" formControlName="region">
              @for (place of places(); track place.value) {
                <option [value]="place.value">{{ place.label }}</option>
              }
            </select>
          </span>
        </fl-field>
        @if (guide().command) {
          <fl-segmented
            class="self-start"
            label="How to make the key"
            [options]="ways"
            [(value)]="way"
          />
        }
      </div>
    </fl-panel>
    <app-provider-guide
      after=""
      finish="Connect"
      [form]="form"
      [guide]="guide()"
      [fields]="fields()"
      [providerName]="providerName()"
      [checking]="saving()"
      [problem]="error()"
      [(shown)]="way"
      (check)="submit()"
    />
    @if (saving()) {
      <p class="text-fl-body-sm text-fl-ink-muted" role="status">
        @if (waiting()) {
          {{ providerName() }} has not accepted the key yet. A new one can take up to
          {{ minutes() }} minutes: Flui keeps trying, leave this page open. If the key is not new,
          cancel and check it.
        } @else {
          Flui is trying the key. This can take a few minutes.
        }
      </p>
    }
  `,
})
export class ProviderStorageKeyGuide implements OnInit {
  private readonly fb = inject(FormBuilder);

  readonly asked = input.required<ObjectStorageKeyFormDto>();
  readonly providerName = input.required<string>();
  readonly saving = input(false);
  readonly waiting = input(false);
  readonly error = input('');
  readonly submitted = output<UseKeyValues>();
  readonly cancelled = output<void>();

  protected readonly ways = [
    { value: 'command', label: 'One command' },
    { value: 'steps', label: 'Step by step' },
  ];
  protected readonly way = signal('steps');
  protected readonly guide = computed(() => this.asked().guide as unknown as ConnectionGuide);
  protected readonly fields = computed<CredentialFieldDefinition[]>(() =>
    this.asked().fields.map((field) => ({ ...field, providerLabel: field.label })),
  );
  protected readonly minutes = computed(() => Math.ceil((this.asked().settlesInSeconds ?? 0) / 60));
  protected readonly places = computed(() => placesOf(this.asked()));
  protected form: FormGroup = this.fb.group({});

  ngOnInit(): void {
    const { fields, defaultRegion } = this.asked();
    this.form = this.fb.group({
      ...Object.fromEntries(
        fields.map((field) => [field.key, ['', field.required ? Validators.required : []]]),
      ),
      region: [defaultRegion],
    });
    if (this.guide().command) this.way.set('command');
  }

  protected aboutPlace(): string {
    const { regions } = this.asked();
    const chosen = regions.find(({ id }) => id === this.form.value.region);
    return [
      chosen?.price ? `Region ${chosen.id}. List price before tax, traffic is charged apart.` : '',
      chosen?.optIn ? 'Turn this region on in your account first.' : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  protected submit(): void {
    if (this.form.invalid || this.saving()) return;
    const typed = Object.entries(this.form.value as Record<string, string>)
      .map(([key, value]) => [key, value.trim()])
      .filter(([, value]) => value);
    this.submitted.emit(Object.fromEntries(typed));
  }
}
