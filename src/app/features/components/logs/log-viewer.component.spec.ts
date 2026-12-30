import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { LogsService } from '../../../core/api/api/logs.service';
import { ChatStarter } from '../../service/chat-starter';
import { LogBook } from '../../service/log-book';
import { LogViewerComponent } from './log-viewer.component';

const T = Date.now() - 60_000;
const line = (second: number) => ({
  ns: `${BigInt(T + second * 1_000) * 1_000_000n}`,
  at: new Date(T + second * 1_000).toISOString(),
  firstAt: new Date(T + second * 1_000).toISOString(),
  level: 'info',
  text: `line ${second}`,
  times: 1,
  source: { kind: 'application', id: 'a1', name: 'shop', clusterId: 'c1' },
  part: 'shop-1',
  fields: null,
});

describe('LogViewerComponent', () => {
  const lines = jasmine.createSpy('lines');
  let everyLine = true;
  beforeEach(() => (everyLine = true));

  async function shown() {
    lines.and.returnValue(of({ lines: [line(2), line(1)], before: null }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        LogBook,
        {
          provide: LogsService,
          useValue: {
            logsControllerLines: lines,
            logsControllerOverview: () => of({ sources: [], buckets: [], step: 60, everyLine }),
            logsControllerHappened: () => of({ events: [] }),
          },
        },
        { provide: ChatStarter, useValue: { ready: () => false } },
      ],
    });
    const book = TestBed.inject(LogBook);
    const hold = spyOn(book, 'hold').and.callThrough();
    book.open({});
    const fixture = TestBed.createComponent(LogViewerComponent);
    fixture.autoDetectChanges();
    const settle = async (ms = 0) => {
      await new Promise((done) => setTimeout(done, ms));
      await fixture.whenStable();
    };
    await settle(30);
    const el = fixture.nativeElement as HTMLElement;
    return { book, hold, settle, el };
  }

  it('goes on following when the line that was open leaves the list', async () => {
    const { book, hold, settle, el } = await shown();
    el.querySelector<HTMLElement>('[data-testid=log-line]')!.click();
    await settle();
    expect(hold.calls.mostRecent().args[0]).toBeTrue();
    lines.and.returnValue(of({ lines: [line(9)], before: null }));
    book.setFloor('error');
    await settle(20);
    expect(hold.calls.mostRecent().args[0]).toBeFalse();
  });

  it('says when the chart leaves the plain lines out', async () => {
    const said = (el: HTMLElement) => el.querySelector('[data-testid=log-only-wrong]');
    expect(said((await shown()).el)).toBeNull();
    TestBed.resetTestingModule();
    everyLine = false;
    expect(said((await shown()).el)).not.toBeNull();
  });

  it('keeps a space at the end while somebody types', async () => {
    const { book, settle, el } = await shown();
    const field = el.querySelector<HTMLInputElement>('.fl-logbar__search input')!;
    field.value = 'connection ';
    field.dispatchEvent(new Event('input'));
    await settle(450);
    expect(book.search()).toBe('connection');
    expect(field.value).toBe('connection ');
    book.aroundMoment(line(1).at);
    await settle();
    expect(field.value).toBe('');
  });

  it('lets the dates be chosen again after they were left alone', async () => {
    const { settle, el } = await shown();
    const range = el.querySelector<HTMLSelectElement>('[data-testid=log-range]')!;
    const choose = async () => {
      range.value = 'between';
      range.dispatchEvent(new Event('change'));
      await settle();
    };
    await choose();
    expect(range.value).toBe('1h');
    const cancel = [...el.querySelectorAll('button')].find((b) => /Cancel/.test(b.textContent!))!;
    cancel.click();
    await settle();
    expect(el.querySelector('app-log-date-range-picker')).toBeNull();
    await choose();
    expect(el.querySelector('app-log-date-range-picker')).not.toBeNull();
  });
});
