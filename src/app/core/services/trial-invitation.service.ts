import { Injectable, effect, inject, untracked } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from './app-config.service';
import { SandboxService } from './sandbox.service';
import { ToastService } from '../../shared/services/toast.service';

export const INVITE_KEY = 'flui:trial-invite';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const SETTLED = new Set([404, 409, 410]);

interface Stashed {
  code: string;
  at: number;
}

export function stashInvitation(code: string | null | undefined, now = Date.now()): void {
  const trimmed = code?.trim();
  if (!trimmed) return;
  try {
    localStorage.setItem(INVITE_KEY, JSON.stringify({ code: trimmed, at: now }));
  } catch {
    return;
  }
}

export function pendingInvitation(now = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(INVITE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Stashed;
    if (typeof value?.code !== 'string' || now - value.at > MAX_AGE_MS) {
      localStorage.removeItem(INVITE_KEY);
      return null;
    }
    return value.code;
  } catch {
    return null;
  }
}

export function dropInvitation(): void {
  try {
    localStorage.removeItem(INVITE_KEY);
  } catch {
    return;
  }
}

@Injectable({ providedIn: 'root' })
export class TrialInvitationService {
  private readonly http = inject(HttpClient);
  private readonly cfg = inject(AppConfigService);
  private readonly sandbox = inject(SandboxService);
  private readonly toast = inject(ToastService);
  private busy = false;
  private hinted = false;

  constructor() {
    effect(() => {
      const session = this.sandbox.session();
      if (!session) return;
      const visitor = session.visitor === true;
      untracked(() => void this.settle(visitor));
    });
  }

  async settle(visitor: boolean): Promise<void> {
    const code = pendingInvitation();
    if (!code || this.busy) return;
    if (visitor) {
      if (!this.hinted) {
        this.hinted = true;
        this.toast.showInfo(
          'Your invitation is saved. Sign in to take up your trial, with GitHub, Google or a password: any account works.',
        );
      }
      return;
    }
    this.busy = true;
    try {
      await firstValueFrom(
        this.http.post(`${this.cfg.apiBaseUrl}/api/v1/sandbox/trials/invitations/redeem`, {
          code,
        }),
      );
      dropInvitation();
      this.toast.showSuccess('Your invitation is in. Your trial starts with your first deploy.');
      this.sandbox.refresh();
    } catch (error) {
      if (error instanceof HttpErrorResponse && SETTLED.has(error.status)) {
        dropInvitation();
        this.toast.showWarning(error.error?.message ?? 'This invitation link could not be used.');
      }
    } finally {
      this.busy = false;
    }
  }
}
