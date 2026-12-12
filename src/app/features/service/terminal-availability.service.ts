import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { AppConfigService } from '../../core/services/app-config.service';

// Hand-written call, not part of the generated API client.
@Injectable({ providedIn: 'root' })
export class TerminalAvailabilityService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);
  private readonly state = signal(false);
  private asked = false;

  /** Whether this installation opens a shell from the browser; false until the API says otherwise. */
  readonly browserTerminal = this.state.asReadonly();

  load(): void {
    if (this.asked) return;
    this.asked = true;
    this.http
      .get<{ browserTerminal: boolean }>(
        `${this.appConfig.apiBaseUrl}/api/v1/terminal/availability`,
      )
      .subscribe({
        next: (a) => this.state.set(a.browserTerminal === true),
        error: () => {
          this.asked = false;
          this.state.set(false);
        },
      });
  }
}
