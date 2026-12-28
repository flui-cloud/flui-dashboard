import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from './app-config.service';

export const WEB_SESSION_PATH = '/api/v1/auth/web-session/';

/** The API's word for "this browser has to sign in again". */
export const SESSION_ENDED = 'SESSION_ENDED';

export function isSessionEnded(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.status === 401 &&
    (error.error as { code?: unknown } | null)?.code === SESSION_ENDED
  );
}

/** Nobody answered: not a refusal, so the person is neither signed in nor out. */
export function isNoAnswer(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500);
}

/**
 * Signing in and out without ever holding a token: the API keeps the session
 * and gives the browser a cookie the page cannot read.
 */
@Injectable({ providedIn: 'root' })
export class WebSessionService {
  private readonly http = inject(HttpClient);
  private readonly cfg = inject(AppConfigService);

  start(options: { returnTo?: string; switchAccount?: boolean } = {}): Observable<{ url: string }> {
    return this.post('start', options);
  }

  finish(answer: { state: string; code: string }): Observable<{ returnTo: string }> {
    return this.post('finish', answer);
  }

  password(email: string, password: string): Observable<{ returnTo: string }> {
    return this.post('password', { email, password });
  }

  end(): Observable<{ url?: string }> {
    return this.post('end', {});
  }

  private post<T>(step: string, body: unknown): Observable<T> {
    return this.http.post<T>(`${this.cfg.apiBaseUrl}${WEB_SESSION_PATH}${step}`, body, {
      withCredentials: true,
    });
  }
}
