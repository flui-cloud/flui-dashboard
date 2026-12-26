import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { AppConfigService } from './app-config.service';
import { AuthService } from './auth.service';
import { LocalAuthService } from './local-auth.service';

export interface SimulationState {
  /** More visitors than one server can serve are being simulated. */
  load: boolean;
  servers: string[];
  /** Copies of applications with nowhere to run. */
  waiting: string[];
}

export type SimulationCommand = 'load/on' | 'load/off' | 'next-server/fails' | 'reset';

/** The controls of the Flui demo that runs on a person's computer. */
@Injectable({ providedIn: 'root' })
export class SimulationService {
  private readonly http = inject(HttpClient);
  private readonly cfg = inject(AppConfigService);
  private readonly auth = inject(AuthService);
  private readonly local = inject(LocalAuthService);
  private readonly options = { headers: { 'x-flui-demo': '1' } };

  readonly state = signal<SimulationState | null>(null);

  get active(): boolean {
    return this.cfg.simulation;
  }

  /** The demo belongs to whoever runs it, so opening it asks for nothing. */
  open(): Observable<void> {
    return this.http
      .post<{ access_token: string; refresh_token?: string }>(this.url('session'), {}, this.options)
      .pipe(
        tap((session) => {
          this.local.adopt(session);
          this.auth.refreshAuthState();
        }),
        map(() => void 0),
      );
  }

  read(): Observable<SimulationState> {
    return this.http
      .get<SimulationState>(this.url('state'), this.options)
      .pipe(tap((state) => this.state.set(state)));
  }

  run(command: SimulationCommand): Observable<void> {
    return this.http.post<SimulationState>(this.url(command), {}, this.options).pipe(
      tap((state) => state.servers && this.state.set(state)),
      map(() => void 0),
    );
  }

  private url(path: string): string {
    return `${this.cfg.apiBaseUrl}/demo/${path}`;
  }
}
