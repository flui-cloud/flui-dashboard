import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { InferenceConnectionDto, ModelOfferDto } from '../../../core/api';
import { InferenceSettingsService } from '../../service/inference-settings.service';
import type { ConnectionGuide } from '../provider/connection-guide';
import { ProviderGuide } from '../provider/provider-guide';
import type { CredentialFieldDefinition } from '../provider/provider-presentation';

/** Makes the key for the models a provider hosts, and connects them. */
@Component({
  selector: 'app-model-offer-connect',
  imports: [ProviderGuide],
  host: { class: 'fl-stack', 'data-testid': 'model-offer' },
  template: `
    <app-provider-guide
      after=""
      finish="Connect"
      [form]="form"
      [guide]="guide()"
      [fields]="fields()"
      [providerName]="offer().name"
      [checking]="connecting()"
      [problem]="problem()"
      (check)="connect()"
    />
  `,
})
export class ModelOfferConnectComponent {
  private readonly settings = inject(InferenceSettingsService);

  readonly offer = input.required<ModelOfferDto>();
  readonly asDefault = input(false);
  readonly connected = output<InferenceConnectionDto>();

  protected readonly connecting = signal(false);
  protected readonly problem = signal('');
  protected readonly form: FormGroup = inject(FormBuilder).group({
    apiKey: ['', Validators.required],
  });
  protected readonly guide = computed(() => this.offer().guide as unknown as ConnectionGuide);
  protected readonly fields = computed<CredentialFieldDefinition[]>(() => {
    const { keyLabel, keyHint } = this.offer();
    return [
      {
        key: 'apiKey',
        label: keyLabel,
        providerLabel: keyLabel,
        hint: keyHint,
        secret: true,
        required: true,
      },
    ];
  });

  protected connect(): void {
    if (this.form.invalid || this.connecting()) return;
    this.connecting.set(true);
    this.problem.set('');
    this.settings
      .connectOffer(this.offer().provider, {
        apiKey: this.form.value.apiKey.trim(),
        isDefault: this.asDefault(),
      })
      .subscribe({
        next: (connection) => {
          this.connecting.set(false);
          this.connected.emit(connection);
        },
        error: (error) => {
          this.connecting.set(false);
          this.problem.set(error?.error?.message ?? 'The models were not connected. Try again.');
        },
      });
  }
}
