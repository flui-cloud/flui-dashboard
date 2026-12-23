import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlCopyId } from '../../../ui/patterns/copy-id';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { SandboxSettings, SandboxSettingsService } from '../../service/sandbox-settings.service';
import { sourceLabel } from './demo-settings.component';

export function newRequestToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

@Component({
  selector: 'app-demo-requests',
  imports: [ReactiveFormsModule, FlAlert, FlCopyId, FlField, FlPanel, FlButton, FlStatus],
  host: { class: 'fl-stack' },
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (error()) {
      <fl-alert tone="error" title="Trial requests">{{ error() }}</fl-alert>
    }
    @if (settings(); as s) {
      @if (s.trialRequestToken !== undefined) {
        <fl-panel title="Trial requests" data-testid="demo-requests">
          <p class="m-0 mb-3 text-fl-body-sm text-fl-ink-muted">
            A service of yours can invite people as they ask, with nobody approving each one. It
            presents the token; while the demo is paused, a guest who tries to deploy without an
            invitation is sent to the request page.
          </p>
          <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-fl-body-sm">
            <dt class="text-fl-ink-muted">Request page</dt>
            <dd class="m-0" data-testid="demo-request-url">
              {{ s.trialRequestUrl ?? 'None' }}
              <span class="text-fl-caption text-fl-ink-muted"
                >· {{ source(s.trialRequestUrlSource ?? 'environment') }}</span
              >
            </dd>
            <dt class="text-fl-ink-muted">Token</dt>
            <dd class="m-0 flex items-center gap-2" data-testid="demo-request-token">
              <fl-status
                [tone]="s.trialRequestToken ? 'success' : 'neutral'"
                [label]="s.trialRequestToken ? 'Set' : 'None'"
              />
              <span class="text-fl-caption text-fl-ink-muted">{{
                source(s.trialRequestTokenSource ?? 'environment')
              }}</span>
            </dd>
          </dl>

          @if (shownToken(); as token) {
            <fl-alert tone="info" title="New token" class="mt-3" data-testid="demo-new-token">
              Shown only now: give it to the service that takes the requests.
              <fl-copy-id class="mt-2" [value]="token" label="token" />
            </fl-alert>
          }

          @if (canOperate()) {
            <form
              class="mt-4 flex flex-wrap items-end gap-2"
              [formGroup]="urlForm"
              (ngSubmit)="saveUrl()"
            >
              <fl-field label="Request page" for="demo-request-url-input" class="w-96 max-w-full">
                <div class="fl-input fl-input--lg">
                  <input
                    id="demo-request-url-input"
                    type="url"
                    placeholder="https://example.com/try"
                    formControlName="url"
                    data-testid="demo-request-url-input"
                  />
                </div>
              </fl-field>
              <button flButton size="sm" type="submit" [disabled]="busy() || urlForm.invalid">
                Save
              </button>
              <button
                flButton
                size="sm"
                type="button"
                data-testid="demo-new-token-button"
                [disabled]="busy()"
                (click)="replaceToken(s)"
              >
                {{ s.trialRequestToken ? 'Replace token' : 'Make a token' }}
              </button>
            </form>
          }
        </fl-panel>
      }
    }
  `,
})
export class DemoRequestsComponent implements OnInit {
  private readonly service = inject(SandboxSettingsService);
  private readonly perms = inject(PermissionService);
  private readonly confirmService = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  readonly settings = signal<SandboxSettings | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly shownToken = signal<string | null>(null);

  readonly canOperate = computed(() => this.perms.can('sandbox:operate'));

  readonly urlForm = this.fb.nonNullable.group({
    url: ['', [Validators.required, Validators.pattern(/^https?:\/\/\S+$/)]],
  });

  protected readonly source = sourceLabel;

  ngOnInit(): void {
    this.service.get().subscribe({
      next: (s) => this.apply(s),
      error: (err) =>
        this.error.set(err?.error?.message ?? 'The trial request settings could not be read.'),
    });
  }

  saveUrl(): void {
    if (this.urlForm.invalid) return;
    const { url } = this.urlForm.getRawValue();
    this.run(
      this.service.update({ trialRequestUrl: url.trim() }),
      'The request page could not be saved.',
    );
  }

  async replaceToken(s: SandboxSettings): Promise<void> {
    if (s.trialRequestToken) {
      const ok = await this.confirmService.confirm({
        title: 'Replace the token',
        body: 'The service that takes the requests stops being able to invite until it has the new token.',
        confirmLabel: 'Replace',
      });
      if (!ok) return;
    }
    const token = newRequestToken();
    this.run(
      this.service.update({ trialRequestToken: token }),
      'The token could not be saved.',
      token,
    );
  }

  private run(call: Observable<SandboxSettings>, failure: string, token?: string): void {
    this.busy.set(true);
    this.error.set(null);
    this.shownToken.set(null);
    call.subscribe({
      next: (s) => {
        this.busy.set(false);
        this.apply(s);
        if (token) this.shownToken.set(token);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? failure);
      },
    });
  }

  private apply(s: SandboxSettings): void {
    this.settings.set(s);
    this.urlForm.reset({ url: s.trialRequestUrl ?? '' });
  }
}
