import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../../core/services/auth.service';
import { AuthService as ApiAuthService } from '../../../../core/api/api/auth.service';
import { OidcAuthService } from '../../../../core/services/oidc-auth.service';
import { WebSessionService, isNoAnswer } from '../../../../core/services/web-session.service';
import { PAGE_NAVIGATOR } from '../../../../core/utils/page-navigator';
import { clearLoopGuard, consumeLoginRedirect } from '../../../../core/utils/safe-redirect';
import { FlAlert } from '../../../../ui/patterns/alert';
import { FlButton } from '../../../../ui/primitives/button';
import { FlSpinner } from '../../../../ui/primitives/spinner';
import { AccountService, accountErrorMessage } from '../../../service/account.service';
import { AuthCard } from '../auth-card';

interface Failure {
  title: string;
  body: string;
  otherAccount?: boolean;
  back?: string;
}

/** What the API puts before the state when the person signed in again to add a device. */
const ADDING_A_DEVICE = 'device.';

const NO_ANSWER: Failure = {
  title: 'Sign-in is not answering',
  body: 'Wait a moment, then try again.',
};
const TOO_LATE: Failure = {
  title: 'This sign-in cannot be used any more',
  body: 'It took too long or was already used.',
};
const NOT_COMPLETED: Failure = {
  title: 'Sign-in was not completed',
  body: 'The sign-in page sent you back without signing you in.',
};
const NO_ACCESS: Failure = {
  title: 'This account cannot open Flui',
  body: 'Ask an administrator for access, or use another account.',
  otherAccount: true,
};
const NOT_KEPT: Failure = {
  title: 'Your browser did not keep the sign-in',
  body: 'Allow cookies for this site, then try again.',
};

/** Where the identity provider sends the browser back. */
@Component({
  selector: 'app-auth-callback',
  imports: [AuthCard, FlAlert, FlButton, FlSpinner],
  template: `
    @if (failure(); as why) {
      <app-auth-card title="Sign-in failed">
        <fl-alert tone="error" [title]="why.title">{{ why.body }}</fl-alert>
        @if (why.otherAccount) {
          <button flButton="primary" [block]="true" type="button" (click)="useAnotherAccount()">
            Use another account
          </button>
        } @else {
          <a flButton="primary" [block]="true" [href]="why.back ?? '/'">Try again</a>
        }
      </app-auth-card>
    } @else {
      <app-auth-card title="Signing you in">
        <div class="flex items-center justify-center gap-2 text-fl-body-sm text-fl-ink-muted">
          <fl-spinner label="Signing in" />
          Completing the sign-in…
        </div>
      </app-auth-card>
    }
  `,
})
export class CallbackComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly oidc = inject(OidcAuthService);
  private readonly apiAuth = inject(ApiAuthService);
  private readonly account = inject(AccountService);
  private readonly webSession = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly navigateAway = inject(PAGE_NAVIGATOR);

  protected readonly failure = signal<Failure | null>(null);

  ngOnInit(): void {
    void (this.oidc.isVisitorSession() ? this.openVisit() : this.finish());
  }

  protected useAnotherAccount(): void {
    this.oidc
      .login({ switchAccount: true })
      .subscribe({ error: (error: unknown) => this.failure.set(failureOf(error)) });
  }

  private async openVisit(): Promise<void> {
    this.auth.refreshAuthState();
    if (this.oidc.getToken()) {
      try {
        await firstValueFrom(this.apiAuth.authControllerOidcSession());
      } catch (error) {
        this.failure.set(isNoAnswer(error) ? NO_ANSWER : NOT_COMPLETED);
        return;
      }
    }
    await this.leave('/');
  }

  private async finish(): Promise<void> {
    const state = this.query.get('state');
    const code = this.query.get('code');
    if (!state || !code) {
      // Opened by hand or from the history: nothing to finish.
      if (this.auth.isUserAuthenticated()) return this.leave('/');
      this.failure.set(NOT_COMPLETED);
      return;
    }
    if (state.startsWith(ADDING_A_DEVICE)) return this.addDevice({ state, code });
    let returnTo: string;
    try {
      ({ returnTo } = await firstValueFrom(this.webSession.finish({ state, code })));
    } catch (error) {
      if (this.auth.isUserAuthenticated()) return this.leave('/');
      this.failure.set(failureOf(error));
      return;
    }
    await firstValueFrom(this.auth.loadCurrentUser());
    if (this.auth.isUserAuthenticated()) return this.leave(returnTo);
    this.failure.set(this.auth.state() === 'unknown' ? NO_ANSWER : NOT_KEPT);
  }

  private async addDevice(answer: { state: string; code: string }): Promise<void> {
    try {
      const { url } = await firstValueFrom(this.account.confirmDevice(answer));
      this.navigateAway(url);
    } catch (error) {
      this.failure.set({
        title: 'This device was not added',
        body: accountErrorMessage(error, 'Start again from your account.'),
        back: '/account',
      });
    }
  }

  private async leave(fallback: string): Promise<void> {
    const wanted = consumeLoginRedirect() ?? fallback;
    clearLoopGuard(wanted);
    if (wanted.startsWith('/')) await this.router.navigateByUrl(wanted, { replaceUrl: true });
    else this.navigateAway(wanted);
  }
}

function failureOf(error: unknown): Failure {
  if (isNoAnswer(error)) return NO_ANSWER;
  const { status, error: body } = error as HttpErrorResponse;
  const code = (body as { code?: string } | null)?.code;
  if (status === 401 && code === 'SIGN_IN_EXPIRED') return TOO_LATE;
  return status === 401 || status === 403 ? NO_ACCESS : NOT_COMPLETED;
}
