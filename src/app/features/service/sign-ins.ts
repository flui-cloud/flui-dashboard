import { Injectable, computed, inject, signal } from '@angular/core';
import { ParamMap } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LogsService } from '../../core/api/api/logs.service';
import { SignInsDto } from '../../core/api/model/signInsDto';
import { LogRange, Span, saySpan, sourceKey, spanFrom, spanOf } from '../model/log.models';
import { whyUnread } from './log-book';

type State = 'coming' | 'here' | 'refused' | 'old' | 'failed';

export const SIGN_IN_RANGES: readonly { value: LogRange; label: string }[] = [
  { value: '1h', label: '1 hour' },
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
];

const times = (n: number, one: string, more = one + 's') =>
  `${n.toLocaleString('en-GB')} ${n === 1 ? one : more}`;

/** Who tried to open one server and who did, for the page that tells it. One for each page. */
@Injectable()
export class SignIns {
  private readonly api = inject(LogsService);
  private readonly seen = signal<SignInsDto | null>(null);
  private readonly read = signal<State>('coming');
  private where: { cluster: string; server: string } | null = null;
  private asked = 0;

  readonly range = signal<LogRange>('24h');
  readonly span = signal<Span | null>(null);
  readonly state = this.read.asReadonly();
  readonly found = this.seen.asReadonly();

  /** Flui itself signs in with a certificate: a person is who came in without one. */
  readonly people = computed(() => this.seen()?.accepted.filter((s) => !s.withCertificate) ?? []);
  readonly byFlui = computed(
    () =>
      this.seen()
        ?.accepted.filter((s) => s.withCertificate)
        .reduce((n, s) => n + s.times, 0) ?? 0,
  );
  readonly when = computed(() => {
    const span = this.span();
    if (span) return `from ${saySpan(span)}`;
    return `in the last ${SIGN_IN_RANGES.find((r) => r.value === this.range())!.label}`;
  });

  readonly verdict = computed(() => {
    const seen = this.seen();
    if (!seen) return null;
    const { refused, refusedThenIn, partial } = seen;
    const tries = `${times(refused, 'attempt')}${partial ? ' or more' : ''} failed ${this.when()}.`;
    if (refusedThenIn) {
      return {
        tone: 'bad' as const,
        title: 'Somebody who failed then got in',
        text: `The same address was refused and later opened a session. ${tries}`,
      };
    }
    const people = this.people().reduce((n, s) => n + s.times, 0);
    if (people) {
      return {
        tone: 'warn' as const,
        title: `Somebody got in ${people === 1 ? 'once' : `${people} times`}`,
        text: `Check that it was you or your team. ${refused ? tries : 'Nobody failed to sign in.'}`,
      };
    }
    return {
      tone: 'good' as const,
      title: this.nobody(refused),
      text: refused ? tries : `No sign-ins ${this.when()}.`,
    };
  });

  private nobody(refused: number): string {
    if (this.byFlui()) return 'Nobody but Flui got in';
    return refused ? 'Nobody got in' : 'Nobody tried';
  }

  /** The lines behind it, in the page of all of them. */
  readonly lines = computed(() => {
    const seen = this.seen();
    if (!seen) return null;
    return {
      source: sourceKey(seen.server),
      ...(!this.people().length && { level: 'warning' }),
      from: seen.from,
      to: seen.to,
    };
  });

  open(path: ParamMap, query: ParamMap): void {
    this.where = { cluster: path.get('cluster') ?? '', server: path.get('server') ?? '' };
    this.span.set(spanFrom(query));
    this.range.set('24h');
    this.seen.set(null);
    this.read.set('coming');
    void this.load();
  }

  look(range: LogRange): void {
    this.range.set(range);
    this.span.set(null);
    this.seen.set(null);
    this.read.set('coming');
    void this.load();
  }

  async load(): Promise<void> {
    if (!this.where) return;
    const mine = ++this.asked;
    const { cluster, server } = this.where;
    const { from, to } = this.span() ?? { from: spanOf(this.range()).from, to: undefined };
    try {
      const seen = await firstValueFrom(
        this.api.logsControllerWhoSignedIn(server, cluster, from, to),
      );
      if (mine !== this.asked) return;
      this.seen.set(seen);
      this.read.set('here');
    } catch (error) {
      if (mine !== this.asked) return;
      this.read.set(whyUnread(error));
    }
  }
}
