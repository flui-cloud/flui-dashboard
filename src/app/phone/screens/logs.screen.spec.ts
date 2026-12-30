import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, ParamMap, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { LogsService } from '../../core/api/api/logs.service';
import { ChatStarter } from '../../features/service/chat-starter';
import { LogsScreen } from './logs.screen';

const T = Date.now() - 60_000;
const source = (id: string, name: string, kind = 'application') => ({
  kind,
  id,
  name,
  clusterId: 'c1',
});
const line = (second: number, text: string, more = {}) => ({
  ns: `${BigInt(T + second * 1_000) * 1_000_000n}`,
  at: new Date(T + second * 1_000).toISOString(),
  firstAt: new Date(T + second * 1_000).toISOString(),
  level: 'info',
  text,
  times: 1,
  source: source('a1', 'shop'),
  part: 'shop-1',
  fields: null,
  ...more,
});

describe('LogsScreen', () => {
  let fixture: ComponentFixture<LogsScreen>;
  let path: BehaviorSubject<ParamMap>;
  let api: Record<string, jasmine.Spy>;

  const el = () => fixture.nativeElement as HTMLElement;
  const one = (id: string) => el().querySelector<HTMLElement>(`[data-testid=${id}]`);
  const all = (id: string) => [...el().querySelectorAll<HTMLElement>(`[data-testid=${id}]`)];
  const texts = () => all('line').map((l) => l.querySelector('.fa-log__text')?.textContent);
  const settle = async () => {
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const tap = async (id: string) => {
    one(id)!.click();
    await settle();
  };
  const asked = () => api['logsControllerLines'].calls.mostRecent().args;

  const start = async (params: Record<string, string> = {}, query: Record<string, string> = {}) => {
    path = new BehaviorSubject(convertToParamMap(params));
    TestBed.configureTestingModule({
      imports: [LogsScreen],
      providers: [
        provideRouter([]),
        { provide: LogsService, useValue: api },
        { provide: ChatStarter, useValue: { ready: () => false } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: path, queryParamMap: of(convertToParamMap(query)) },
        },
      ],
    });
    fixture = TestBed.createComponent(LogsScreen);
    await settle();
  };

  beforeEach(() => {
    api = {
      logsControllerLines: jasmine
        .createSpy()
        .and.returnValue(
          of({ lines: [line(5, 'new', { times: 3 }), line(1, 'old')], before: null }),
        ),
      logsControllerOverview: jasmine.createSpy().and.returnValue(
        of({
          sources: [
            { ...source('a1', 'shop'), errors: 1, warnings: 0, others: 4, wrote: true },
            {
              ...source('n1', 'worker-1', 'server'),
              errors: 0,
              warnings: 31,
              others: 0,
              wrote: true,
            },
          ],
          buckets: [],
          step: 60,
          everyLine: true,
          from: new Date(T).toISOString(),
          to: new Date(T).toISOString(),
        }),
      ),
      logsControllerHappened: jasmine.createSpy().and.returnValue(
        of({
          events: [
            {
              id: 'e1',
              kind: 'problem',
              at: new Date(T + 3_000).toISOString(),
              title: 'worker-1 has a full disk',
              short: 'Disk almost full',
              severity: 'warning',
              cause: 'server_disk',
              source: source('n1', 'worker-1', 'server'),
            },
          ],
        }),
      ),
    };
  });

  it('shows who wrote each line, and what happened between them', async () => {
    await start();
    expect(texts()).toEqual(['new', 'old']);
    expect(all('line')[0].textContent).toContain('shop');
    expect(all('line')[0].textContent).toContain('3 times');
    expect(one('event')!.getAttribute('href')).toBe('/monitor/servers/c1/worker-1/problems');
  });

  it('changes whose lines only when Show is touched', async () => {
    await start();
    const before = api['logsControllerLines'].calls.count();
    await tap('sources');
    all('source')[1].click();
    await settle();
    expect(api['logsControllerLines'].calls.count()).toBe(before);
    await tap('show');
    expect(asked()[0]).toEqual(['a1']);
    expect(asked()[1]).toBeUndefined();
    expect(one('show')).toBeNull();
  });

  it('forgets what was ticked when the sheet is closed', async () => {
    await start();
    await tap('sources');
    await tap('tick-all');
    expect((one('show') as HTMLButtonElement).disabled).toBeTrue();
    await tap('close');
    await tap('sources');
    expect(all('source').every((box) => (box as HTMLInputElement).checked)).toBeTrue();
  });

  it('opens one line whole, and reads what was around it', async () => {
    await start({}, { level: 'error' });
    all('line')[0].click();
    await settle();
    expect(el().querySelector('pre')?.textContent).toBe('new');
    await tap('around');
    expect(asked()[7]).toBe('all');
    expect(Date.parse(asked()[5]) - Date.parse(asked()[4])).toBeLessThanOrEqual(10 * 60_000);
    expect(one('span')).not.toBeNull();
    expect(one('live')!.textContent).toContain('Go live');
  });

  it('is about one application under its address, with nobody else to choose', async () => {
    await start({ id: 'a1' });
    expect(asked()[0]).toEqual(['a1']);
    expect(all('line')[0].textContent).not.toContain('shop');
    await tap('sources');
    expect(all('source')).toEqual([]);
    path.next(convertToParamMap({ id: 'a2' }));
    await settle();
    expect(asked()[0]).toEqual(['a2']);
  });

  it('says it when the logs cannot be read, instead of that nothing was written', async () => {
    api['logsControllerLines'].and.returnValue(throwError(() => new Error('no')));
    await start();
    expect(el().textContent).toContain('The logs cannot be read right now');
    expect(one('live')).toBeNull();
  });
});
