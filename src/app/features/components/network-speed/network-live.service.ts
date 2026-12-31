import { HttpClient } from '@angular/common/http';
import { DOCUMENT, Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { AppConfigService } from '../../../core/services/app-config.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { addSample } from './network-speed.logic';
import { LiveSample, NetworkLiveState, NetworkSpeed, PastSample } from './network-speed.models';

export type LivePhase = 'off' | 'starting' | 'live' | 'paused' | 'failed';

const PATH = '/infrastructure/network-speed';
/** A tab somebody comes straight back to is not worth stopping for. */
const HIDDEN_FOR_MS = 30_000;
const TURN_MARGIN_MS = 300;
const SOONEST_MS = 1_000;
const RECONNECT_MS = 3_000;

/**
 * Measures for as long as somebody is looking, and for ten minutes at most.
 * Only `start` begins, and only a visible page asks for the next turn: the API
 * holds the same limits by itself.
 */
@Injectable()
export class NetworkLiveService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly auth = inject(AuthService);
  private readonly sandbox = inject(SandboxService);
  private readonly permissions = inject(PermissionService);
  private readonly document = inject(DOCUMENT);

  readonly phase = signal<LivePhase>('off');
  readonly notMeasuring = signal<string[]>([]);
  private readonly all = signal<Record<string, LiveSample[]>>({});
  readonly samples = computed(() => this.all());

  private cluster: string | null = null;
  private until = 0;
  private visit = 0;
  private turnTimer?: ReturnType<typeof setTimeout>;
  private hiddenTimer?: ReturnType<typeof setTimeout>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private stream: AbortController | null = null;
  private left = false;

  ngOnDestroy(): void {
    this.left = true;
    this.stop();
  }

  read(cluster: string | null): Promise<NetworkSpeed> {
    return firstValueFrom(this.http.get<NetworkSpeed>(this.url('', cluster)));
  }

  history(cluster: string | null): Promise<PastSample[]> {
    return firstValueFrom(this.http.get<PastSample[]>(this.url('/history', cluster)));
  }

  mayMeasure(): boolean {
    return (
      !this.sandbox.inSandbox() &&
      !this.permissions.isSectionReadOnly('clusters') &&
      this.permissions.can('cluster:manage')
    );
  }

  /** Who may not measure still sees what somebody else is measuring. */
  async start(cluster: string | null, underWay?: NetworkLiveState): Promise<void> {
    this.stop();
    if (this.left) return;
    this.cluster = cluster;
    this.all.set({});
    if (!this.mayMeasure()) {
      if (underWay?.until && !this.sandbox.inSandbox()) this.follow(underWay);
      return;
    }
    this.phase.set('starting');
    await this.ask('/live');
  }

  /** Stops asking and listening. What is running ends by itself within a minute. */
  stop(): void {
    this.quiet();
    this.seenAgain();
    this.until = 0;
    this.notMeasuring.set([]);
    this.phase.set('off');
  }

  visibility(visible: boolean): void {
    this.seenAgain();
    if (!this.until) return;
    if (!visible) {
      this.stopUnlessSeen();
      return;
    }
    if (this.stream) return;
    if (Date.now() >= this.until) this.over();
    else if (this.mayMeasure()) void this.ask('/live/renew');
    else void this.listen();
  }

  private seenAgain(): void {
    clearTimeout(this.hiddenTimer);
    this.hiddenTimer = undefined;
  }

  private stopUnlessSeen(): void {
    this.hiddenTimer ??= setTimeout(() => this.quiet(), HIDDEN_FOR_MS);
  }

  private async ask(path: '/live' | '/live/renew'): Promise<void> {
    const visit = this.visit;
    try {
      const state = await firstValueFrom(
        this.http.post<NetworkLiveState>(this.url(path, this.cluster), {}),
      );
      if (visit === this.visit) this.follow(state);
    } catch {
      if (visit !== this.visit) return;
      this.quiet();
      this.until = 0;
      this.phase.set('failed');
    }
  }

  private follow(state: NetworkLiveState): void {
    if (!state.until) {
      this.over();
      return;
    }
    this.until = Date.now() + state.leftMs;
    // Opened in the background, or hidden while the answer was on its way.
    if (this.document.visibilityState === 'hidden') this.stopUnlessSeen();
    this.notMeasuring.set(state.notMeasuring);
    clearTimeout(this.turnTimer);
    if (state.askAgainInMs !== null && this.mayMeasure()) {
      const wait = Math.max(SOONEST_MS, state.askAgainInMs + TURN_MARGIN_MS);
      this.turnTimer = setTimeout(() => void this.ask('/live/renew'), wait);
    }
    if (!this.stream) void this.listen();
  }

  private over(): void {
    this.quiet();
    this.until = 0;
    this.phase.set('paused');
  }

  /** An answer still on its way counts for nothing once this is called. */
  private quiet(): void {
    this.visit++;
    clearTimeout(this.turnTimer);
    clearTimeout(this.retryTimer);
    this.stream?.abort();
    this.stream = null;
  }

  private async listen(): Promise<void> {
    const stream = new AbortController();
    this.stream = stream;
    try {
      const token = this.auth.getToken();
      const answer = await fetch(this.url('/live', this.cluster), {
        signal: stream.signal,
        credentials: 'include',
        headers: {
          Accept: 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!answer.ok || !answer.body) throw new Error(String(answer.status));
      for await (const event of eventsOf(answer.body)) {
        if (stream.signal.aborted) return;
        if (event.type === 'over') return this.over();
        if (event.type === 'sample') this.take(event.data as LiveSample);
      }
    } catch {
      // Falls through to listening again, which measures nothing more.
    }
    if (stream.signal.aborted) return;
    this.retryTimer = setTimeout(() => {
      if (Date.now() < this.until) void this.listen();
      else this.over();
    }, RECONNECT_MS);
  }

  private take(sample: LiveSample): void {
    this.phase.set('live');
    this.all.update((all) => ({
      ...all,
      [sample.link]: addSample(all[sample.link] ?? [], sample),
    }));
  }

  private url(path: string, cluster: string | null): string {
    const of = cluster ? `?cluster=${encodeURIComponent(cluster)}` : '';
    return `${this.config.apiBaseUrl ?? ''}/api/v1${PATH}${path}${of}`;
  }
}

async function* eventsOf(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<{ type: string; data: unknown }> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let waiting = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    waiting += decoder.decode(value, { stream: true });
    const frames = waiting.split('\n\n');
    waiting = frames.pop() ?? '';
    for (const frame of frames) {
      const of = (name: string) =>
        frame
          .split('\n')
          .filter((line) => line.startsWith(name))
          .map((line) => line.slice(name.length).trim())
          .join('\n');
      const data = of('data:');
      if (data) yield { type: of('event:') || 'message', data: JSON.parse(data) };
    }
  }
}
