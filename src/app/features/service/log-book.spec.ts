import { HttpErrorResponse } from '@angular/common/http';
import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { LogsService } from '../../core/api/api/logs.service';
import { LogLineDto } from '../../core/api/model/logLineDto';
import { LogsDto } from '../../core/api/model/logsDto';
import { LogBook } from './log-book';

const T = Date.parse('2026-12-30T10:00:00.000Z');
const source = { kind: 'application' as const, id: 'a1', name: 'shop', clusterId: 'c1' };
const line = (second: number, text = `line ${second}`): LogLineDto => ({
  ns: `${BigInt(T + second * 1_000) * 1_000_000n}`,
  at: new Date(T + second * 1_000).toISOString(),
  firstAt: new Date(T + second * 1_000).toISOString(),
  level: 'info',
  text,
  times: 1,
  source,
  part: 'shop-1',
  fields: null,
});
const answer = (lines: LogLineDto[], before: string | null = null) =>
  of({ lines, before, newest: null, from: '', to: '' } as LogsDto);

const AFTER = 10;
const TOGETHER = 11;

describe('LogBook', () => {
  let lines: jasmine.Spy<(...asked: unknown[]) => Observable<LogsDto>>;
  let overview: jasmine.Spy;
  let book: LogBook;
  const texts = () => book.lines().map((l) => l.text);

  beforeEach(() => {
    jasmine
      .clock()
      .install()
      .mockDate(new Date(T + 60_000));
    lines = jasmine.createSpy('lines').and.returnValue(answer([line(2), line(1)]));
    overview = jasmine.createSpy('overview').and.returnValue(
      of({
        sources: [
          { ...source, errors: 0, warnings: 0, others: 2, wrote: true },
          { ...source, id: 'a2', name: 'api', errors: 0, warnings: 0, others: 0, wrote: false },
        ],
        buckets: [],
        step: 60,
        everyLine: true,
        from: '',
        to: '',
      }),
    );
    TestBed.configureTestingModule({
      providers: [
        LogBook,
        {
          provide: LogsService,
          useValue: {
            logsControllerLines: lines,
            logsControllerOverview: overview,
            logsControllerHappened: () => of({ events: [] }),
          },
        },
      ],
    });
  });

  /** Made inside the test, so that its clock is the one of the test. */
  const opened = (scope = {}) => {
    book = TestBed.inject(LogBook);
    book.open(scope);
    tick();
  };

  it('follows what is written, and never asks again for what it has', fakeAsync(() => {
    opened();
    lines.and.returnValue(answer([line(4), line(2)]));
    tick(5_000);
    expect(texts()).toEqual(['line 4', 'line 2', 'line 1']);
    const asked = lines.calls.mostRecent().args;
    expect(asked[AFTER]).toBe(line(2).ns);
    expect(asked[TOGETHER]).toBeFalse();
    discardPeriodicTasks();
  }));

  it('shows a line that came twice once', fakeAsync(() => {
    opened();
    lines.and.returnValue(answer([line(4)]));
    tick(10_000);
    expect(texts()).toEqual(['line 4', 'line 2', 'line 1']);
    expect(book.lines()[0].times).toBe(1);
    discardPeriodicTasks();
  }));

  it('keeps new lines aside while somebody reads further down', fakeAsync(() => {
    opened();
    book.hold(true);
    lines.and.returnValue(answer([line(4)]));
    tick(5_000);
    expect(texts()).toEqual(['line 2', 'line 1']);
    expect(book.unseen()).toBe(1);
    book.show();
    expect(texts()[0]).toBe('line 4');
    expect(book.unseen()).toBe(0);
    discardPeriodicTasks();
  }));

  it('stops following a stretch of time, and starts again from Live', fakeAsync(() => {
    opened();
    book.aroundMoment(line(1).at);
    tick();
    const before = lines.calls.count();
    tick(15_000);
    expect(book.following()).toBeFalse();
    expect(lines.calls.count()).toBe(before);
    book.setLive(true);
    tick();
    expect(book.span()).toBeNull();
    expect(book.following()).toBeTrue();
    discardPeriodicTasks();
  }));

  it('drops an answer that comes after another question', fakeAsync(() => {
    opened();
    let late!: (value: LogsDto) => void;
    lines.and.returnValue(
      new Observable((to) => {
        late = (value) => {
          to.next(value);
          to.complete();
        };
      }),
    );
    book.setFloor('error');
    lines.and.returnValue(answer([line(7, 'broken')]));
    book.setFloor('warning');
    tick();
    late({ lines: [line(9, 'late')], before: null } as unknown as LogsDto);
    tick();
    expect(texts()).toEqual(['broken']);
    discardPeriodicTasks();
  }));

  it('adds earlier lines below, and keeps what it has when they do not come', fakeAsync(() => {
    lines.and.returnValue(answer([line(2)], line(2).ns));
    opened();
    lines.and.returnValue(throwError(() => new Error('no')));
    void book.earlier();
    tick();
    expect(texts()).toEqual(['line 2']);
    expect(book.failedOnce()).toBe(1);
    lines.and.returnValue(answer([line(1)]));
    void book.earlier();
    tick();
    expect(texts()).toEqual(['line 2', 'line 1']);
    expect(book.before()).toBeNull();
    discardPeriodicTasks();
  }));

  it('asks for nobody once nobody is picked, and says so', fakeAsync(() => {
    opened();
    const before = lines.calls.count();
    book.pick(new Set());
    tick();
    expect(lines.calls.count()).toBe(before);
    expect(book.lines()).toEqual([]);
    expect(book.nothing()).toBe('Nothing is picked');
    discardPeriodicTasks();
  }));

  it('is about everything again when the last one is ticked back', fakeAsync(() => {
    opened();
    book.toggle('application/a2');
    expect(book.picks()).toEqual(new Set(['application/a1']));
    book.toggle('application/a2');
    expect(book.picks()).toBeNull();
    tick();
    discardPeriodicTasks();
  }));

  it('tells an application out of reach from one that wrote nothing', fakeAsync(() => {
    lines.and.returnValue(answer([]));
    opened({ applications: ['a2'] });
    expect(book.nothing()).toBe('Nothing was written');
    book.open({ applications: ['of-others'] });
    tick();
    expect(book.nothing()).toBe('Nothing here for you to read');
    discardPeriodicTasks();
  }));

  it('keeps the chart that was asked for when the level changes before it came', fakeAsync(() => {
    book = TestBed.inject(LogBook);
    let come!: () => void;
    overview.and.returnValue(
      new Observable((to) => {
        come = () => to.next({ sources: [source], buckets: [] });
      }),
    );
    book.open({});
    book.setFloor('error');
    tick();
    come();
    tick();
    expect(book.sources().length).toBe(1);
    expect(overview).toHaveBeenCalledTimes(1);
    discardPeriodicTasks();
  }));

  it('does not replace the list under somebody who reads when a lot came at once', fakeAsync(() => {
    opened();
    book.hold(true);
    lines.and.returnValue(answer([line(9)], line(9).ns));
    tick(5_000);
    expect(texts()).toEqual(['line 2', 'line 1']);
    expect(book.unseen()).toBe(1);
    lines.and.returnValue(answer([line(9), line(8)]));
    book.hold(false);
    tick();
    expect(texts()).toEqual(['line 9', 'line 8']);
    discardPeriodicTasks();
  }));

  it('tells days that are not kept from logs that cannot be read', fakeAsync(() => {
    lines.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    opened();
    expect(book.state()).toBe('old');
    const before = lines.calls.count();
    tick(15_000);
    expect(lines.calls.count()).toBe(before);
    discardPeriodicTasks();
  }));

  it('forgets that earlier lines did not come once something came', fakeAsync(() => {
    lines.and.returnValue(answer([line(2)], line(2).ns));
    opened();
    lines.and.returnValue(throwError(() => new Error('no')));
    void book.earlier();
    tick();
    lines.and.returnValue(answer([line(1)]));
    void book.earlier();
    tick();
    expect(book.failedOnce()).toBe(0);
    discardPeriodicTasks();
  }));
});
