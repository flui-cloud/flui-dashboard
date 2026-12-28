import {
  Component,
  HostBinding,
  OnInit,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent, interval, merge } from 'rxjs';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { PAGE_NAVIGATOR } from '../../../../core/utils/page-navigator';
import {
  REDIRECT_KEY,
  consumeLoginRedirect,
  bumpLoopGuard,
  clearLoopGuard,
  LOOP_GUARD_MAX_ATTEMPTS,
} from '../../../../core/utils/safe-redirect';
import { AppConfigService } from '../../../../core/services/app-config.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { visitorRefusalLine } from '../try/visitor-refusal';
import { INSTALL_FLUI_URL } from '../../../../core/utils/install-flui';
import { FlAlert } from '../../../../ui/patterns/alert';
import { FlField } from '../../../../ui/patterns/field';
import { FlButton } from '../../../../ui/primitives/button';
import { FlSpinner } from '../../../../ui/primitives/spinner';
import { AuthCard } from '../auth-card';

const TRY_AGAIN_MS = 10_000;

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, AuthCard, FlAlert, FlField, FlButton, FlSpinner],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (loopDetected()) {
      <app-auth-card title="Sign-in failed">
        <fl-alert tone="error" [title]="'We could not sign you in to ' + loopHost()">
          Try again in a few moments. If the problem continues, contact support.
        </fl-alert>
        <a flButton="primary" [block]="true" href="/">Back to the dashboard</a>
      </app-auth-card>
    } @else if (noAnswer()) {
      <app-auth-card title="Flui is not answering">
        <div class="flex flex-col gap-4" data-testid="no-answer">
          <button
            flButton="primary"
            [block]="true"
            type="button"
            [disabled]="loading()"
            (click)="tryAgain()"
          >
            Try again
          </button>
        </div>
      </app-auth-card>
    } @else if (visitorRefused(); as line) {
      <app-auth-card title="Flui demo">
        <div class="flex flex-col gap-4" data-testid="visitor-refused">
          <p class="m-0 text-center text-fl-body-sm">{{ line }}</p>
          <div class="flex justify-center gap-2">
            <a flButton="primary" routerLink="/try">Try again</a>
            <a
              flButton
              [href]="installUrl"
              target="_blank"
              rel="noopener"
              data-testid="install-flui"
              >Install Flui</a
            >
          </div>
        </div>
      </app-auth-card>
    } @else if (signedOut()) {
      <app-auth-card title="Signed out">
        <div class="flex flex-col gap-4" data-testid="signed-out">
          <p class="m-0 text-center text-fl-body-sm text-fl-ink-muted">You are signed out.</p>
          <button flButton="primary" [block]="true" type="button" (click)="signIn()">
            Sign in again
          </button>
        </div>
      </app-auth-card>
    } @else if (authMode() === 'oidc') {
      <app-auth-card title="Sign in to Flui">
        <div class="flex items-center justify-center gap-2 text-fl-body-sm text-fl-ink-muted">
          <fl-spinner label="Redirecting" />
          Redirecting to the sign-in provider…
        </div>
      </app-auth-card>
    } @else {
      <app-auth-card title="Sign in to Flui">
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="flex flex-col gap-4" novalidate>
          <fl-field label="Email" for="email" [error]="emailError()">
            <div class="fl-input fl-input--lg">
              <input
                id="email"
                type="email"
                formControlName="email"
                autocomplete="email"
                placeholder="admin@flui.cloud"
                [attr.aria-invalid]="isInvalid('email')"
              />
            </div>
          </fl-field>

          <fl-field label="Password" for="password" [error]="passwordError()">
            <div class="fl-input fl-input--lg">
              <input
                id="password"
                type="password"
                formControlName="password"
                autocomplete="current-password"
                [attr.aria-invalid]="isInvalid('password')"
              />
            </div>
          </fl-field>

          @if (errorMessage()) {
            <fl-alert tone="error" title="Sign-in failed">{{ errorMessage() }}</fl-alert>
          }

          <button flButton="primary" [block]="true" type="submit" [disabled]="loading()">
            @if (loading()) {
              <fl-spinner label="Signing in" />
              Signing in…
            } @else {
              Sign in
            }
          </button>
        </form>
        <p authFooter class="m-0 text-center text-fl-caption text-fl-ink-muted">
          flui.cloud &copy; {{ year }}
        </p>
      </app-auth-card>
    }
  `,
})
export class LoginComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly cfg = inject(AppConfigService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly navigateAway = inject(PAGE_NAVIGATOR);
  private readonly themeService = inject(ThemeService);
  protected readonly installUrl = INSTALL_FLUI_URL;

  @HostBinding('class.dark') get darkMode() {
    return this.themeService.isDarkMode();
  }

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  loading = signal(false);
  errorMessage = signal<string | null>(null);
  authMode = signal<'local' | 'oidc'>('local');
  loopDetected = signal(false);
  loopHost = signal<string>('');
  visitorRefused = signal<string | null>(null);
  signedOut = signal(false);
  noAnswer = signal(false);
  readonly year = new Date().getFullYear();

  constructor() {
    merge(interval(TRY_AGAIN_MS), fromEvent(globalThis, 'online'))
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.noAnswer() && !this.loading()) this.tryAgain();
      });
  }

  ngOnInit(): void {
    this.authMode.set(this.cfg.authMode);

    const redirect = this.route.snapshot.queryParams['redirect'];
    if (this.cfg.simulation) {
      void this.router.navigate(['/try'], { queryParams: { redirect }, replaceUrl: true });
      return;
    }
    if (redirect) sessionStorage.setItem(REDIRECT_KEY, redirect);
    const query = this.route.snapshot.queryParamMap;
    if (query.get('visitor') === 'refused') {
      this.visitorRefused.set(visitorRefusalLine(query.get('reason')));
      return;
    }
    if (this.cfg.authMode === 'oidc' && query.get('loggedOut') === 'true') {
      this.signedOut.set(true);
      return;
    }
    if (this.auth.state() === 'unknown') {
      this.noAnswer.set(true);
      return;
    }
    if (redirect) {
      const state = bumpLoopGuard(redirect);
      if (state.count > LOOP_GUARD_MAX_ATTEMPTS) {
        try {
          this.loopHost.set(new URL(redirect).host);
        } catch {
          this.loopHost.set(redirect);
        }
        this.loopDetected.set(true);
        sessionStorage.removeItem(REDIRECT_KEY);
        clearLoopGuard(redirect);
        return;
      }
    }

    if (this.cfg.authMode === 'oidc') this.leaveToSignIn();
  }

  /** Nobody is sent to sign in only because the network was away for a moment. */
  tryAgain(): void {
    this.loading.set(true);
    this.auth.loadCurrentUser().subscribe(() => {
      this.loading.set(false);
      const state = this.auth.state();
      if (state === 'unknown') return;
      this.noAnswer.set(false);
      if (state === 'in') this.goBack();
      else if (this.cfg.authMode === 'oidc') this.leaveToSignIn();
    });
  }

  private leaveToSignIn(): void {
    this.auth.login().subscribe({ error: () => this.noAnswer.set(true) });
  }

  private goBack(): void {
    const redirect = consumeLoginRedirect();
    if (redirect && !redirect.startsWith('/')) this.navigateAway(redirect);
    else void this.router.navigateByUrl(redirect ?? '/', { replaceUrl: true });
  }

  signIn(): void {
    this.visitorRefused.set(null);
    this.signedOut.set(false);
    if (this.cfg.authMode === 'oidc') this.leaveToSignIn();
  }

  emailError(): string | null {
    if (!this.isInvalid('email')) return null;
    const ctrl = this.form.controls.email;
    if (ctrl.hasError('required')) return 'Email is required.';
    if (ctrl.hasError('email')) return 'Enter a valid email address.';
    return null;
  }

  passwordError(): string | null {
    if (!this.isInvalid('password')) return null;
    const ctrl = this.form.controls.password;
    if (ctrl.hasError('required')) return 'Password is required.';
    if (ctrl.hasError('minlength')) return 'Password must be at least 6 characters.';
    return null;
  }

  isInvalid(field: string): boolean {
    const ctrl = this.form.get(field);
    return !!(ctrl?.invalid && ctrl.touched);
  }

  onSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.errorMessage.set(null);
    this.loading.set(true);

    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () => {
        this.loading.set(false);
        if (this.auth.isUserAuthenticated()) this.goBack();
        else {
          this.errorMessage.set(
            'Your browser did not keep the sign-in. Allow cookies for this site.',
          );
        }
      },
      error: (err) => {
        this.loading.set(false);
        if (err?.status === 401) {
          this.errorMessage.set('Invalid email or password.');
        } else if (err?.status === 429) {
          this.errorMessage.set('Too many attempts. Wait a minute, then try again.');
        } else {
          this.errorMessage.set('Login failed. Please try again.');
        }
      },
    });
  }
}
