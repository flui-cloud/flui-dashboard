import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LogsService } from '../../core/api/api/logs.service';
import { LogOverviewDto } from '../../core/api/model/logOverviewDto';
import { poll } from '../../core/state/poll';
import {
  LogEvent,
  LogFloor,
  LogLine,
  LogRange,
  LogScope,
  LogsAsked,
  Span,
  around,
  lineKey,
  pickedScope,
  rowsOf,
  searched,
  sourceKey,
  spanOf,
  withNew,
  withOlder,
} from '../model/log.models';

const EVERY_MS = 5_000;
const COUNTS_EVERY_MS = 30_000;
const PAGE = 200;
const FOLLOWED = 1_000;
const KEPT = 2_000;
/** Lines reach the store late and out of order. */
const LATE_NS = 5_000_000_000n;

/** `old`: from before the lines that are kept. */
type State = 'coming' | 'here' | 'refused' | 'old' | 'failed';

/** The lines of one page: what was asked for, what came, and what is being written now. One for each page. */
@Injectable()
export class LogBook {
  private readonly api = inject(LogsService);

  private readonly scope = signal<LogScope>({});
  private readonly found = signal<readonly LogLine[]>([]);
  private readonly waiting = signal<readonly LogLine[]>([]);
  private readonly happened = signal<readonly LogEvent[]>([]);
  private readonly counts = signal<LogOverviewDto | null>(null);
  private readonly older = signal<string | null>(null);
  private readonly read = signal<State>('coming');
  private readonly busy = signal(false);

  /** Null is everything this person may read, whatever that will be. */
  private readonly choice = signal<ReadonlySet<string> | null>(null);
  readonly floor = signal<LogFloor>('all');
  readonly search = signal('');
  readonly range = signal<LogRange>('1h');
  /** A stretch of time that was asked for by its ends, in place of the last hour. */
  readonly span = signal<Span | null>(null);
  /** A part of the chart: the lines are of that part, the chart stays whole. */
  readonly part = signal<Span | null>(null);
  readonly withEvents = signal(true);
  readonly live = signal(true);

  readonly picks = this.choice.asReadonly();
  readonly state = this.read.asReadonly();
  readonly loading = this.busy.asReadonly();
  readonly overview = this.counts.asReadonly();
  readonly before = this.older.asReadonly();
  readonly following = computed(() => this.live() && !this.span() && !this.part());
  /** New lines not shown yet, because somebody is reading further down. */
  readonly unseen = computed(() => this.waiting().length);
  readonly sources = computed(() => this.counts()?.sources ?? []);
  readonly events = computed(() =>
    this.withEvents() && !this.search()
      ? this.happened().filter((e) => this.floor() === 'all' || e.kind === 'problem')
      : [],
  );
  readonly lines = this.found.asReadonly();
  readonly rows = computed(() => {
    const part = this.part();
    const events = part ? this.events().filter((e) => inside(e.at, part)) : this.events();
    return rowsOf(this.found(), events, !!this.older());
  });
  readonly shownSpan = computed(() => this.part() ?? this.span());
  /** Which copies wrote, in the order they were met: "Copy 2" stays the same one. */
  readonly copies = signal<readonly string[]>([]);

  /** Why there is no line, in a few words. */
  readonly nothing = computed(() => {
    if (this.picks()?.size === 0) return 'Nothing is picked';
    if (this.outOfReach()) return 'Nothing here for you to read';
    if (this.search()) return 'Nothing says that';
    if (this.floor() === 'error') return 'No errors';
    return this.floor() === 'warning' ? 'No warnings and no errors' : 'Nothing was written';
  });
  private readonly outOfReach = computed(() => {
    const [seen, about] = [this.counts(), this.scope().applications];
    if (!seen) return false;
    const mine = new Set(seen.sources.map((source) => source.id));
    return about ? !about.some((id) => mine.has(id)) : !seen.sources.length;
  });

  private asked = 0;
  /** The chart and the events do not follow the level or the part of the chart. */
  private askedWhole = 0;
  private known = new Set<string>();
  private first: bigint | null = null;
  private newest: bigint | null = null;
  private counted = 0;
  private holding = false;
  private catching = false;
  /** More came than one look brings, while somebody was reading. */
  private behind = false;

  constructor() {
    poll(() => void this.follow(), EVERY_MS, { destroyRef: inject(DestroyRef) });
  }

  open(scope: LogScope, at: Partial<LogsAsked> = {}): void {
    this.scope.set(scope);
    this.choice.set(at.source ? new Set([at.source]) : null);
    this.floor.set(at.floor ?? 'all');
    this.search.set(searched(at.search ?? ''));
    this.range.set(at.range ?? '1h');
    this.span.set(at.span ?? null);
    this.part.set(null);
    this.counts.set(null);
    this.happened.set([]);
    this.found.set([]);
    this.copies.set([]);
    this.read.set('coming');
    void this.reload();
  }

  /** What the page is about changes, and everything chosen on it stays. */
  about(scope: LogScope): void {
    this.scope.set(scope);
    void this.reload();
  }

  isPicked(key: string): boolean {
    return this.choice()?.has(key) ?? true;
  }

  toggle(key: string): void {
    const all = new Set(this.choice() ?? this.sources().map(sourceKey));
    if (!all.delete(key)) all.add(key);
    this.pick(all.size === this.sources().length ? null : all);
  }

  only(key: string): void {
    this.pick(new Set([key]));
  }

  pick(keys: ReadonlySet<string> | null): void {
    this.choice.set(keys);
    void this.reload();
  }

  setFloor(floor: LogFloor): void {
    this.floor.set(floor);
    void this.reload(false);
  }

  setSearch(typed: string): void {
    const words = searched(typed);
    if (words === this.search()) return;
    this.search.set(words);
    void this.reload();
  }

  setRange(range: LogRange): void {
    this.range.set(range);
    this.span.set(null);
    this.part.set(null);
    void this.reload();
  }

  /** When and whose at once. No range keeps the stretch of time that is shown. */
  choose({ range, picks }: { range: LogRange | null; picks: ReadonlySet<string> | null }): void {
    this.choice.set(picks);
    if (range) this.setRange(range);
    else void this.reload();
  }

  setSpan(span: Span): void {
    this.span.set(span);
    this.part.set(null);
    void this.reload();
  }

  setPart(part: Span | null): void {
    this.part.set(part);
    void this.reload(false);
  }

  /** Back from a part of the time to all of it. */
  wholeTime(): void {
    if (this.part()) this.setPart(null);
    else this.setRange(this.range());
  }

  /** Everything of a moment: what is written next to a line often explains it. */
  aroundMoment(at: string): void {
    this.floor.set('all');
    this.search.set('');
    this.setSpan(around(at));
  }

  setLive(on: boolean): void {
    this.live.set(on);
    if (!on) return;
    if (this.span() || this.part()) {
      this.span.set(null);
      this.part.set(null);
    }
    void this.reload();
  }

  /** While somebody reads further down, new lines wait instead of moving the page. */
  hold(on: boolean): void {
    this.holding = on;
    if (!on) this.show();
  }

  show(): void {
    if (this.behind) return void this.reload();
    if (!this.waiting().length) return;
    this.found.update((shown) => this.kept(withNew(shown, this.waiting())));
    this.waiting.set([]);
  }

  async reload(counts = true): Promise<void> {
    const mine = ++this.asked;
    if (counts) this.askedWhole++;
    this.behind = false;
    this.failedOnce.set(0);
    const whose = pickedScope(this.scope(), this.choice());
    this.busy.set(true);
    this.waiting.set([]);
    const asking = counts ? [this.count(), this.happen()] : [];
    try {
      const answer = whose
        ? await this.ask(whose, { ...this.linesSpan(), limit: PAGE })
        : { lines: [], before: null };
      if (mine !== this.asked) return;
      this.found.set(answer.lines);
      this.meet(answer.lines);
      this.older.set(answer.before ?? null);
      this.known = new Set();
      this.first = answer.lines[0] ? BigInt(answer.lines[0].ns) : null;
      this.newest = this.first;
      this.read.set('here');
    } catch (error) {
      if (mine !== this.asked) return;
      this.found.set([]);
      this.older.set(null);
      this.newest = null;
      this.read.set(whyUnread(error));
    } finally {
      if (mine === this.asked) this.busy.set(false);
    }
    await Promise.all(asking);
  }

  async earlier(): Promise<void> {
    const before = this.older();
    const whose = pickedScope(this.scope(), this.choice());
    if (!before || !whose || this.busy()) return;
    const mine = this.asked;
    this.busy.set(true);
    try {
      const answer = await this.ask(whose, { ...this.linesSpan(), before, limit: PAGE });
      if (mine !== this.asked) return;
      this.found.update((shown) => withOlder(shown, answer.lines));
      this.failedOnce.set(0);
      this.older.set(answer.before ?? null);
    } catch {
      if (mine === this.asked) this.failedOnce.update((n) => n + 1);
    } finally {
      if (mine === this.asked) this.busy.set(false);
    }
  }

  /** How often earlier lines did not come: the page says it, and keeps what it has. */
  readonly failedOnce = signal(0);

  private async follow(): Promise<void> {
    if (!this.following() || this.busy() || this.catching) return;
    if (this.read() === 'refused' || this.read() === 'old') return;
    if (this.read() === 'failed') return this.reload();
    const mine = this.asked;
    const whose = pickedScope(this.scope(), this.choice());
    if (!whose) return;
    this.catching = true;
    try {
      const after = this.after();
      const answer = await this.ask(whose, {
        ...this.wholeSpan(),
        after: after === null ? undefined : String(after),
        limit: FOLLOWED,
        together: false,
      });
      if (mine !== this.asked) return;
      if (answer.before && after !== null) {
        if (!this.holding) return void this.reload();
        this.behind = true;
      }
      this.take(answer.lines);
      if (Date.now() - this.counted > COUNTS_EVERY_MS) {
        await Promise.all([this.count(), this.happen()]);
      }
    } catch {
      // The next look asks again from the same moment, so nothing is lost.
    } finally {
      this.catching = false;
    }
  }

  /** What came with the first answer was put together already: it is not asked for again. */
  private after(): bigint | null {
    if (this.newest === null) return null;
    const late = this.newest - LATE_NS;
    return this.first !== null && this.first > late ? this.first : late;
  }

  private take(lines: readonly LogLine[]): void {
    const fresh = lines.filter((line) => !this.known.has(lineKey(line)));
    this.known = new Set(lines.map(lineKey));
    for (const { ns } of lines) {
      if (this.newest === null || BigInt(ns) > this.newest) this.newest = BigInt(ns);
    }
    if (!fresh.length) return;
    this.meet(fresh);
    this.waiting.update((all) => [...fresh, ...all].slice(0, KEPT));
    if (!this.holding) this.show();
  }

  private meet(lines: readonly LogLine[]): void {
    const met = new Set(this.copies());
    for (const { source, part } of [...lines].reverse()) {
      if (source.kind === 'application' && part) met.add(part);
    }
    if (met.size > this.copies().length) this.copies.set([...met]);
  }

  private kept(lines: LogLine[]): LogLine[] {
    if (lines.length <= KEPT) return lines;
    const some = lines.slice(0, KEPT);
    this.older.set(some.at(-1)!.ns);
    return some;
  }

  private async count(): Promise<void> {
    const mine = this.askedWhole;
    this.counted = Date.now();
    const { from, to } = this.wholeSpan();
    const whose = pickedScope(this.scope(), this.choice()) ?? { clusterId: this.scope().clusterId };
    try {
      const answer = await firstValueFrom(
        this.api.logsControllerOverview(
          copy(whose.applications),
          copy(whose.servers),
          whose.flui,
          whose.clusterId,
          from,
          to,
          this.search() || undefined,
        ),
      );
      if (mine === this.askedWhole) this.counts.set(answer);
    } catch {
      // The lines say it when nothing can be read; an old chart is better than none.
    }
  }

  private async happen(): Promise<void> {
    const mine = this.askedWhole;
    const whose = pickedScope(this.scope(), this.choice());
    if (!whose) return this.happened.set([]);
    const { from, to } = this.wholeSpan();
    try {
      const { events } = await firstValueFrom(
        this.api.logsControllerHappened(
          copy(whose.applications),
          copy(whose.servers),
          whose.flui,
          whose.clusterId,
          from,
          to,
        ),
      );
      if (mine === this.askedWhole) this.happened.set(events);
    } catch {
      if (mine === this.askedWhole) this.happened.set([]);
    }
  }

  /** Up to now unless somebody said until when: which moment that is, the server knows. */
  private wholeSpan(): Partial<Span> {
    return this.span() ?? { from: spanOf(this.range()).from };
  }

  private linesSpan(): Partial<Span> {
    return this.part() ?? this.wholeSpan();
  }

  private ask(
    whose: LogScope,
    more: Partial<Span> & {
      limit: number;
      before?: string;
      after?: string;
      together?: boolean;
    },
  ) {
    return firstValueFrom(
      this.api.logsControllerLines(
        copy(whose.applications),
        copy(whose.servers),
        whose.flui,
        whose.clusterId,
        more.from,
        more.to,
        this.search() || undefined,
        this.floor(),
        more.limit,
        more.before,
        more.after,
        more.together,
      ),
    );
  }
}

const copy = (ids: readonly string[] | undefined) => (ids ? [...ids] : undefined);

const inside = (at: string, { from, to }: Span) =>
  Date.parse(at) >= Date.parse(from) && Date.parse(at) <= Date.parse(to);

/** Why nothing could be read. A question is only refused as wrong when it is about days that are not kept. */
export function whyUnread(error: unknown): 'refused' | 'old' | 'failed' {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  if (status === 400) return 'old';
  return [403, 404].includes(status) ? 'refused' : 'failed';
}
