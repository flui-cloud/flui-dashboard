import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { provideIcons } from '@ng-icons/core';
import { lucideEye, lucideEyeOff } from '@ng-icons/lucide';
import { FlButton } from '../../../ui/primitives/button';
import { FlField } from '../../../ui/patterns/field';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlStatus } from '../../../ui/primitives/status';
import { GuideCheck, doubtAbout } from './connection-guide';
import { CredentialFieldDefinition } from './provider-presentation';

const SEVERAL_LINES = new Set(['multiline', 'json', 'pem']);
const LARGEST_FILE = 20_000;

/** One value a provider asks for: a line, or a file that can be chosen or pasted. */
@Component({
  selector: 'app-provider-credential-input',
  imports: [ReactiveFormsModule, FlButton, FlField, FlIcon, FlStatus],
  providers: [provideIcons({ lucideEye, lucideEyeOff })],
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'block' },
  template: `
    <ng-container [formGroup]="form()">
      <fl-field
        [label]="(field().providerLabel || field().label) + (field().required ? '' : ' (optional)')"
        [for]="id()"
        [hint]="hinted() ? field().hint : undefined"
        [error]="problem() || doubt()"
      >
        @if (severalLines()) {
          <div class="flex flex-col items-start gap-2">
            <textarea
              class="fl-textarea fl-mono w-full"
              rows="4"
              [class.credential-hidden]="field().secret && !shown()"
              [id]="id()"
              [formControlName]="field().key"
              [attr.placeholder]="placeholder() || null"
              autocomplete="off"
              spellcheck="false"
            ></textarea>
            @if (form().enabled) {
              <div class="flex flex-wrap gap-2">
                <button flButton size="sm" type="button" (click)="file.click()">
                  Choose the file
                </button>
                @if (field().secret) {
                  <button flButton="ghost" size="sm" type="button" (click)="shown.set(!shown())">
                    {{ shown() ? 'Hide' : 'Show' }}
                  </button>
                }
              </div>
            }
            <input
              #file
              type="file"
              class="hidden"
              [attr.aria-label]="field().label + ' file'"
              (change)="read(file)"
            />
          </div>
        } @else {
          <span class="fl-input fl-input--lg">
            <input
              [id]="id()"
              [type]="field().secret && !shown() ? 'password' : 'text'"
              [formControlName]="field().key"
              [attr.placeholder]="placeholder() || null"
              autocomplete="off"
              spellcheck="false"
            />
            @if (field().secret && form().enabled) {
              <button
                type="button"
                class="inline-flex text-fl-ink-muted hover:text-fl-ink"
                [attr.aria-label]="shown() ? 'Hide value' : 'Show value'"
                (click)="shown.set(!shown())"
              >
                <fl-icon [name]="shown() ? 'lucideEyeOff' : 'lucideEye'" />
              </button>
            }
          </span>
        }
        @if (looksRight()) {
          <fl-status tone="success" label="Looks right" />
        }
      </fl-field>
    </ng-container>
  `,
  styles: `
    .credential-hidden {
      -webkit-text-security: disc;
    }
  `,
})
export class ProviderCredentialInput {
  readonly form = input.required<FormGroup>();
  readonly field = input.required<CredentialFieldDefinition>();
  readonly prefix = input('credential-');
  readonly placeholder = input('');
  readonly hinted = input(true);
  readonly checks = input<Record<string, GuideCheck>>();
  protected readonly check = computed(() => this.checks()?.[this.field().key]);

  protected readonly shown = signal(false);
  protected readonly unreadable = signal('');
  protected readonly id = computed(() => this.prefix() + this.field().key);
  protected readonly severalLines = computed(() => SEVERAL_LINES.has(this.field().format ?? ''));

  protected problem(): string | null {
    if (this.unreadable()) return this.unreadable();
    const control = this.form().get(this.field().key);
    return control?.errors && control.touched ? 'This field is required' : null;
  }

  protected doubt(): string {
    const value = this.value();
    if (!value) return '';
    const elsewhere = Object.entries(this.form().value).some(
      ([key, other]) => key !== this.field().key && other === value && this.checks()?.[key],
    );
    if (this.check() && elsewhere) return 'You already pasted this value in another field.';
    return doubtAbout(value, this.check());
  }

  protected looksRight(): boolean {
    return !!this.check() && !!this.value() && !this.problem() && !this.doubt();
  }

  private value(): string {
    return String(this.form().get(this.field().key)?.value ?? '').trim();
  }

  async read(chooser: HTMLInputElement): Promise<void> {
    const file = chooser.files?.[0];
    chooser.value = '';
    if (!file) return;
    this.unreadable.set(
      file.size > LARGEST_FILE ? 'This file is too large to be the right one.' : '',
    );
    if (this.unreadable()) return;
    this.form()
      .get(this.field().key)
      ?.setValue((await file.text()).trim());
  }
}
