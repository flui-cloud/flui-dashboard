import { Injectable, inject } from '@angular/core';
import { Socket } from 'socket.io-client';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { LocalAuthService } from './local-auth.service';
import { OidcAuthService } from './oidc-auth.service';
import { AppConfigService } from './app-config.service';
import { SessionOverService } from './session-over.service';

const RETRY_FIRST_MS = 1000;
const RETRY_MAX_MS = 60_000;

/**
 * Keeps a live connection signed in. The API closes one when the session or
 * the access behind it changes, and refuses it when neither is there: both
 * times the page asks again who is signed in before it tries once more.
 */
@Injectable({ providedIn: 'root' })
export class WebSocketAuthService {
  private readonly auth = inject(AuthService);
  private readonly local = inject(LocalAuthService);
  private readonly oidc = inject(OidcAuthService);
  private readonly cfg = inject(AppConfigService);
  private readonly over = inject(SessionOverService);

  private readonly release = new WeakMap<Socket, () => void>();
  private renewing: Promise<string | null> | null = null;

  getToken(): string | null {
    return this.auth.getToken();
  }

  /** The cookie is what signs a person in; only a visit has a token to send. */
  authOptions(): { auth: { token: string }; withCredentials: true } {
    return { auth: { token: this.getToken() ?? '' }, withCredentials: true };
  }

  /**
   * Call `close` on the socket when done with it, or a retry may open it again.
   * `reopen: false` is for a connection that means nothing once interrupted.
   */
  attach(socket: Socket, options: { reopen: boolean } = { reopen: true }): void {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let wait = RETRY_FIRST_MS;
    let closed = false;

    const again = () => {
      if (closed || !options.reopen || timer) return;
      timer = setTimeout(() => {
        timer = null;
        if (!closed && !socket.connected) socket.connect();
      }, wait);
      wait = Math.min(wait * 2, RETRY_MAX_MS);
    };

    const onConnect = () => {
      wait = RETRY_FIRST_MS;
    };
    const onRefused = async () => {
      // Still trying on its own: the network failed, not the sign-in.
      if (socket.active) return;
      if (this.getToken()) {
        const token = await this.renew();
        if (!token) return;
        socket.auth = { token };
        again();
      } else if ((await this.over.confirm()) !== 'out') {
        again();
      }
    };
    const onDisconnect = (reason: string) => {
      if (reason === 'io server disconnect') again();
    };

    socket.on('connect', onConnect);
    socket.on('connect_error', onRefused);
    socket.on('disconnect', onDisconnect);
    this.release.set(socket, () => {
      closed = true;
      if (timer) clearTimeout(timer);
      socket.off('connect', onConnect);
      socket.off('connect_error', onRefused);
      socket.off('disconnect', onDisconnect);
    });
  }

  close(socket: Socket | null | undefined): void {
    if (!socket) return;
    this.release.get(socket)?.();
    this.release.delete(socket);
    socket.disconnect();
  }

  private renew(): Promise<string | null> {
    this.renewing ??= this.newToken().finally(() => {
      this.renewing = null;
    });
    return this.renewing;
  }

  private async newToken(): Promise<string | null> {
    try {
      if (this.cfg.authMode === 'oidc') {
        return this.oidc.hasRefreshToken() ? await firstValueFrom(this.oidc.renewToken()) : null;
      }
      return this.local.getRefreshToken() ? await firstValueFrom(this.local.refresh()) : null;
    } catch {
      return null;
    }
  }
}
