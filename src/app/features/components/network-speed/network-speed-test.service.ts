import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from '../../../core/services/app-config.service';
import { SpeedTests } from './network-speed.models';

const PATH = '/infrastructure/network-speed/tests';
const LOOK_AGAIN_MS = 1_000;

/** The speed tests of the clusters, or of the servers of one. Only `start` moves anything. */
@Injectable()
export class NetworkSpeedTestService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);

  readonly tests = signal<SpeedTests | null>(null);
  readonly refused = signal<string | null>(null);
  readonly starting = signal(false);
  readonly busy = computed(() => this.starting() || !!this.tests()?.running);
  readonly rests = computed(() => (this.tests()?.waitMs ?? 0) > 0);

  readonly cluster = signal<string | null>(null);
  private asked = 0;
  private timer?: ReturnType<typeof setTimeout>;

  ngOnDestroy(): void {
    this.asked++;
    clearTimeout(this.timer);
  }

  async show(cluster: string | null): Promise<void> {
    this.cluster.set(cluster);
    this.tests.set(null);
    this.refused.set(null);
    await this.read();
  }

  async start(link: string): Promise<void> {
    if (this.busy()) return;
    this.starting.set(true);
    this.refused.set(null);
    try {
      await firstValueFrom(this.http.post(this.url(), { link }));
    } catch (error) {
      this.refused.set(reasonOf(error));
    } finally {
      await this.read();
      this.starting.set(false);
    }
  }

  private async read(): Promise<void> {
    const asked = ++this.asked;
    clearTimeout(this.timer);
    const tests = await firstValueFrom(this.http.get<SpeedTests>(this.url())).catch(() => null);
    if (asked !== this.asked) return;
    if (tests) this.tests.set(tests);
    const known = this.tests();
    const again = known?.running ? LOOK_AGAIN_MS : tests?.waitMs;
    if (again) this.timer = setTimeout(() => void this.read(), again);
  }

  private url(): string {
    const cluster = this.cluster();
    const of = cluster ? `?cluster=${encodeURIComponent(cluster)}` : '';
    return `${this.config.apiBaseUrl ?? ''}/api/v1${PATH}${of}`;
  }
}

function reasonOf(error: unknown): string {
  const said = error instanceof HttpErrorResponse ? error.error?.message : null;
  return typeof said === 'string' ? said : 'Flui could not start the test.';
}
